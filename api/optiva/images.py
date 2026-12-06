from io import BytesIO
from PIL import Image, ImageOps, UnidentifiedImageError
from fastapi import HTTPException

MAX_PHOTO_BYTES = 5 * 1024 * 1024

def normalize_photo(data: bytes) -> bytes:
    if len(data) > MAX_PHOTO_BYTES:
        raise HTTPException(413, "Each photo must be 5 MB or smaller.")
    try:
        with Image.open(BytesIO(data), formats=("JPEG", "PNG", "WEBP")) as source:
            if source.width * source.height > 20_000_000 or getattr(source, "n_frames", 1) != 1:
                raise HTTPException(422, "Use a still image under 20 megapixels.")
            image = ImageOps.exif_transpose(source).convert("RGB")
            image.thumbnail((1600, 1600))
            output = BytesIO()
            image.save(output, format="JPEG", quality=85, optimize=True)
            return output.getvalue()
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError):
        raise HTTPException(422, "Upload a valid JPEG, PNG or WebP photo.") from None
