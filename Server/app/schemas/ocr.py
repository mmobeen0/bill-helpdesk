"""OCR output: page images plus one canonical text with block offsets."""

from pydantic import BaseModel, ConfigDict

BBox = tuple[float, float, float, float]


class OcrBlock(BaseModel):
    """One layout block; `start` and `end` index into the document text."""

    page: int
    label: str
    start: int
    end: int
    bbox: BBox | None


class PageSize(BaseModel):
    """Pixel size of a processed page image; block boxes use these coordinates."""

    width: int
    height: int


class OcrDocument(BaseModel):
    """The OCR result for one upload."""

    text: str
    blocks: list[OcrBlock]
    pages: list[PageSize]


class OcrLine(BaseModel):
    """One printed line or table cell, in page image coordinates."""

    model_config = ConfigDict(frozen=True)

    page: int
    text: str
    bbox: BBox


class FieldLocation(BaseModel):
    """Where an extracted value is printed."""

    page: int
    bbox: BBox
