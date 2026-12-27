"""Validate uploads and turn them into page images."""

import io
from pathlib import Path

import pypdfium2 as pdfium
from PIL import Image, ImageOps, UnidentifiedImageError

from app.config import Settings
from app.errors import FileTooLargeError, UnsupportedFileError

IMAGE_FORMATS = {"JPEG", "PNG", "WEBP", "BMP", "TIFF", "GIF", "MPO"}
MAX_EDGE = 2600
PDF_DPI = 200


def check_size(data: bytes, settings: Settings) -> None:
    """Reject empty and oversized uploads."""
    if not data:
        raise UnsupportedFileError("The file is empty.")
    if len(data) > settings.max_upload_mb * 1024 * 1024:
        raise FileTooLargeError(f"Files are limited to {settings.max_upload_mb} MB.")


def _pdf_pages(data: bytes, max_pages: int) -> list[Image.Image]:
    try:
        document = pdfium.PdfDocument(data)
    except pdfium.PdfiumError as error:
        raise UnsupportedFileError("The PDF could not be opened.") from error
    try:
        if len(document) > max_pages:
            raise FileTooLargeError(f"PDFs are limited to {max_pages} pages.")
        return [page.render(scale=PDF_DPI / 72).to_pil() for page in document]
    finally:
        document.close()


def _image(data: bytes) -> Image.Image:
    try:
        with Image.open(io.BytesIO(data)) as image:
            if image.format not in IMAGE_FORMATS:
                raise UnsupportedFileError(f"{image.format} images are not supported.")
            return ImageOps.exif_transpose(image).copy()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
        raise UnsupportedFileError("Upload an image or a PDF.") from error


def save_pages(data: bytes, folder: Path, settings: Settings) -> list[Path]:
    """Write every page as an upright RGB PNG and return the paths."""
    check_size(data, settings)
    is_pdf = data.startswith(b"%PDF")
    images = _pdf_pages(data, settings.max_pdf_pages) if is_pdf else [_image(data)]
    folder.mkdir(parents=True, exist_ok=True)
    paths = []
    for number, image in enumerate(images, start=1):
        page = image.convert("RGB")
        page.thumbnail((MAX_EDGE, MAX_EDGE))
        path = folder / f"input-{number}.png"
        page.save(path)
        paths.append(path)
    return paths
