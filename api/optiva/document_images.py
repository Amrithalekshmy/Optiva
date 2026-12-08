from collections.abc import Iterator
from contextlib import closing
from io import BytesIO
from threading import Lock

import pypdfium2 as pdfium
from fastapi import HTTPException
from PIL import Image, ImageOps, UnidentifiedImageError

MAX_UPLOAD = 5 * 1024 * 1024
MAX_PIXELS = 20_000_000
_pdfium_lock = Lock()

def read_image(data: bytes, longest_side: int = 2200) -> Image.Image:
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "Choose a file up to 5 MB.")
    try:
        with Image.open(BytesIO(data), formats=("JPEG", "PNG", "WEBP")) as source:
            if source.width * source.height > MAX_PIXELS or getattr(source, "n_frames", 1) != 1:
                raise HTTPException(422, "Choose a still image under 20 megapixels.")
            image = ImageOps.exif_transpose(source)
            image.thumbnail((longest_side, longest_side))
            return image.convert("RGB")
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError):
        raise HTTPException(422, "Choose a valid JPEG, PNG or WebP image.") from None

def document_pages(data: bytes) -> Iterator[Image.Image]:
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "Choose a file up to 5 MB.")
    if not data.startswith(b"%PDF-"):
        yield read_image(data)
        return
    try:
        with _pdfium_lock, pdfium.PdfDocument(data) as document:
            if not 1 <= len(document) <= 3:
                raise HTTPException(422, "Choose a prescription PDF with one to three pages.")
            pages = []
            for index in range(len(document)):
                with closing(document[index]) as page:
                    width, height = page.get_size()
                    if min(width, height) < 8 or max(width, height) / min(width, height) > 20:
                        raise HTTPException(422, "The PDF page size cannot be scanned.")
                    with closing(page.render(scale=min(2.5, 2400 / max(width, height)))) as bitmap:
                        pages.append(bitmap.to_pil().convert("RGB"))
        yield from pages
    except (pdfium.PdfiumError, OSError, ValueError, OverflowError):
        raise HTTPException(422, "Choose a valid, unlocked prescription PDF.") from None
