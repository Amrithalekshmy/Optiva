from io import BytesIO

import pytest
from fastapi import HTTPException
from PIL import Image

from optiva.images import normalize_photo
from optiva.models import Credentials, Eye
from optiva.security import password_hash, password_matches

def test_password_hashes_are_salted_and_whitespace_is_preserved():
    secret = "  passphrase with spaces  "
    stored = password_hash(secret)
    assert stored != password_hash(secret)
    assert password_matches(secret, stored)
    assert not password_matches(secret.strip(), stored)
    assert Credentials(email="member@example.com", password=secret).password == secret

def test_invalid_lens_power_is_rejected():
    with pytest.raises(ValueError):
        Eye(sphere=-1.15)

def test_image_upload_is_decoded_and_metadata_removed():
    original = BytesIO()
    image = Image.new("RGB", (32, 24), "beige")
    exif = Image.Exif()
    exif[270] = "private metadata"
    image.save(original, format="JPEG", exif=exif)
    with Image.open(BytesIO(normalize_photo(original.getvalue()))) as normalized:
        assert normalized.size == (32, 24)
        assert 270 not in normalized.getexif()

def test_invalid_image_rejected():
    with pytest.raises(HTTPException) as response:
        normalize_photo(b"Not a photo")
    assert response.value.status_code == 422
