"""PaddleOCR-VL reading of page images into one text with block offsets."""

import hashlib
import json
import logging
import os
import shutil
import sysconfig
import threading
from collections.abc import Callable
from html.parser import HTMLParser
from pathlib import Path
from typing import Any, Protocol

from PIL import Image
from pydantic import BaseModel, TypeAdapter

from app.config import Settings
from app.errors import OcrError
from app.schemas.ocr import BBox, OcrBlock, OcrDocument, OcrLine, PageSize

logger = logging.getLogger(__name__)
PIPELINE_VERSION = "v1.8"
LINE_DETECTOR = "PP-OCRv5_mobile_det"
LINE_RECOGNIZER = "en_PP-OCRv5_mobile_rec"
LINES = TypeAdapter(list[OcrLine])


class RawBlock(BaseModel):
    """A block as returned by the engine."""

    label: str
    content: str
    bbox: BBox | None


class RawLine(BaseModel):
    """A line of text as returned by the engine."""

    text: str
    bbox: BBox


class PageResult(BaseModel):
    """One read page."""

    size: PageSize
    blocks: list[RawBlock]


class OcrEngine(Protocol):
    """Anything that can read a page image."""

    def read_page(self, source: Path, processed: Path) -> PageResult:
        """Read `source` and write the image that boxes refer to to `processed`."""
        ...

    def read_lines(self, image: Path) -> list[RawLine]:
        """Find every printed line of a processed page image."""
        ...


class _TableText(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.rows: list[list[str]] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag == "tr":
            self.rows.append([])
        elif tag in {"td", "th"} and self.rows:
            self.rows[-1].append("")

    def handle_data(self, data: str) -> None:
        if self.rows and self.rows[-1]:
            self.rows[-1][-1] += data


def block_text(content: str) -> str:
    """Flatten an HTML table to one `cell | cell` line per row."""
    if "<table" not in content:
        return content.strip()
    parser = _TableText()
    parser.feed(content)
    lines = (" | ".join(cell.strip() for cell in row) for row in parser.rows)
    return "\n".join(line for line in lines if line.strip(" |"))


def build_document(pages: list[PageResult]) -> OcrDocument:
    """Join blocks in reading order and record where each one lands."""
    text = ""
    blocks = []
    for number, page in enumerate(pages, start=1):
        for block in page.blocks:
            content = block_text(block.content)
            if not content:
                continue
            start = len(text)
            text += content
            blocks.append(
                OcrBlock(
                    page=number,
                    label=block.label,
                    start=start,
                    end=len(text),
                    bbox=block.bbox,
                )
            )
            text += "\n\n"
    return OcrDocument(text=text, blocks=blocks, pages=[page.size for page in pages])


def _add_cuda_libraries() -> None:
    """Let Windows find the CUDA DLLs installed as Python packages."""
    if os.name != "nt":
        return
    for folder in Path(sysconfig.get_paths()["purelib"], "nvidia").glob("*/bin"):
        os.add_dll_directory(str(folder))
        os.environ["PATH"] = f"{folder}{os.pathsep}{os.environ['PATH']}"


class PaddleOcrEngine:
    """PaddleOCR-VL-1.8 loaded on first use."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._pipeline: Any = None
        self._line_reader: Any = None
        self._lock = threading.Lock()

    @property
    def loaded(self) -> bool:
        """Whether the model is in memory."""
        return self._pipeline is not None

    def load(self) -> Any:
        """Load the model once."""
        if self._pipeline is None:
            os.environ.setdefault("PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK", "True")
            _add_cuda_libraries()
            from paddleocr import PaddleOCRVL

            self._pipeline = PaddleOCRVL(
                pipeline_version=PIPELINE_VERSION,
                device=self.settings.ocr_device,
                use_doc_orientation_classify=self.settings.ocr_orientation,
                use_doc_unwarping=self.settings.ocr_unwarping,
                use_chart_recognition=self.settings.ocr_chart_recognition,
            )
        return self._pipeline

    def read_page(self, source: Path, processed: Path) -> PageResult:
        """Run the model on one image; only one page is read at a time."""
        with self._lock:
            result = next(iter(self.load().predict(str(source))))
        image = result["doc_preprocessor_res"]["output_img"]
        Image.fromarray(image[:, :, ::-1]).save(processed)
        blocks = [
            RawBlock(
                label=block.label,
                content=block.content or "",
                bbox=tuple(float(value) for value in block.bbox)
                if block.bbox is not None
                else None,
            )
            for block in result["parsing_res_list"]
        ]
        size = PageSize(width=image.shape[1], height=image.shape[0])
        return PageResult(size=size, blocks=blocks)

    def _load_line_reader(self) -> Any:
        if self._line_reader is None:
            os.environ.setdefault("PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK", "True")
            _add_cuda_libraries()
            from paddleocr import PaddleOCR

            self._line_reader = PaddleOCR(
                device=self.settings.ocr_device,
                text_detection_model_name=LINE_DETECTOR,
                text_recognition_model_name=LINE_RECOGNIZER,
                use_doc_orientation_classify=False,
                use_doc_unwarping=False,
                use_textline_orientation=False,
            )
        return self._line_reader

    def read_lines(self, image: Path) -> list[RawLine]:
        """Read line boxes; the image is already upright."""
        with self._lock:
            result = next(iter(self._load_line_reader().predict(str(image))))
        return [
            RawLine(text=text, bbox=tuple(float(value) for value in box))
            for text, box in zip(result["rec_texts"], result["rec_boxes"], strict=True)
        ]


class OcrService:
    """Read every page of a case, reusing cached results for identical images."""

    def __init__(self, settings: Settings, engine: OcrEngine) -> None:
        self.settings = settings
        self.engine = engine

    def _cache_key(self, source: Path) -> str:
        options = [
            PIPELINE_VERSION,
            self.settings.ocr_orientation,
            self.settings.ocr_unwarping,
            self.settings.ocr_chart_recognition,
        ]
        digest = hashlib.sha256(source.read_bytes())
        digest.update(json.dumps(options).encode())
        return digest.hexdigest()[:24]

    def _read_page(self, source: Path, processed: Path, use_cache: bool) -> PageResult:
        cache = self.settings.data_dir / "ocr_cache" / self._cache_key(source)
        stored, image = cache.with_suffix(".json"), cache.with_suffix(".png")
        if use_cache and stored.is_file() and image.is_file():
            shutil.copyfile(image, processed)
            return PageResult.model_validate_json(stored.read_text(encoding="utf-8"))
        try:
            page = self.engine.read_page(source, processed)
        except Exception as error:
            logger.exception("OCR failed for %s", source)
            raise OcrError(f"OCR failed: {error}") from error
        cache.parent.mkdir(parents=True, exist_ok=True)
        stored.write_text(page.model_dump_json(), encoding="utf-8")
        shutil.copyfile(processed, image)
        return page

    def read(
        self,
        folder: Path,
        use_cache: bool = True,
        on_page: Callable[[int, int], None] | None = None,
    ) -> OcrDocument:
        """Read the `input-N.png` pages of a case and save `ocr.json`.

        `on_page` is told the page number and page count before each page.
        """
        sources = sorted(
            folder.glob("input-*.png"), key=lambda path: int(path.stem.split("-")[1])
        )
        if not sources:
            raise OcrError("The case has no pages.")
        pages = []
        for number, source in enumerate(sources, start=1):
            if on_page:
                on_page(number, len(sources))
            processed = folder / f"page-{number}.png"
            pages.append(self._read_page(source, processed, use_cache))
        document = build_document(pages)
        path = folder / "ocr.json"
        path.write_text(document.model_dump_json(), encoding="utf-8")
        (folder / "lines.json").unlink(missing_ok=True)
        return document

    def lines(self, folder: Path) -> list[OcrLine]:
        """Line boxes of the `page-N.png` images, read once and cached."""
        path = folder / "lines.json"
        if path.is_file():
            return LINES.validate_json(path.read_bytes())
        lines = []
        number = 1
        while (image := folder / f"page-{number}.png").is_file():
            try:
                found = self.engine.read_lines(image)
            except Exception as error:
                logger.exception("Line reading failed for %s", image)
                raise OcrError(f"OCR failed: {error}") from error
            lines += [
                OcrLine(page=number, text=line.text, bbox=line.bbox) for line in found
            ]
            number += 1
        path.write_bytes(LINES.dump_json(lines))
        return lines
