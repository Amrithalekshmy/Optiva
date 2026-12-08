from io import BytesIO
import os
from shutil import which

import pytest
from PIL import Image, ImageDraw, ImageFont

from optiva.arm_scan import parse_markings, scan_marking
from optiva.frame_vision import analyze_front, estimate_dimensions

def synthetic_frame():
    image = Image.new("RGB", (800, 420), "white")
    draw = ImageDraw.Draw(image)
    color = "#49382d"
    draw.rounded_rectangle((100, 105, 363, 305), radius=55, fill=color)
    draw.rounded_rectangle((437, 105, 700, 305), radius=55, fill=color)
    draw.rectangle((345, 155, 455, 173), fill=color)
    draw.rounded_rectangle((114, 120, 349, 289), radius=45, fill="white")
    draw.rounded_rectangle((451, 120, 686, 289), radius=45, fill="white")
    return image

def test_frame_vision_traces_both_lenses_and_calibrates_using_lens_width():
    vision, warnings = analyze_front(synthetic_frame())
    assert vision is not None, warnings
    assert vision.lenses[0][0] < vision.lenses[1][0]
    result = estimate_dimensions(vision, 50)
    assert result["frame_width"]["value"] == pytest.approx(127, abs=4)
    assert result["lens_height"]["value"] == pytest.approx(36, abs=3)
    assert result["frame_width"]["uncertainty_mm"] >= 2
    with Image.open(BytesIO(vision.asset)) as image:
        assert image.mode == "RGBA"
        alpha = image.getchannel("A")
        assert alpha.getextrema() == (0, 255)
        assert alpha.getpixel((120, 100)) == 0
        assert alpha.getpixel((120, 5)) == 255

def test_missing_boundaries_and_conflicting_markings_are_not_guessed():
    assert analyze_front(Image.new("RGB", (640, 480), "white"))[0] is None
    assert parse_markings(["52□18 140"]) == {"lens_width": 52, "bridge": 18, "temple_length": 140}
    assert parse_markings(["52□18 140  48-20-135"]) == {}
    assert parse_markings(["MODEL 77855388 ONLY"]) == {}
    assert parse_markings(["5218 140"]) == {}

def test_real_arm_ocr_reads_light_markings_on_dark_acetate():
    if not which(os.environ.get("TESSERACT_CMD", "tesseract")):
        pytest.skip("Tesseract is required to run the real OCR integration test")
    arm = Image.new("RGB", (700, 180), "#201d1b")
    ImageDraw.Draw(arm).text((350, 90), "52-18-140", fill="white",
                            font=ImageFont.load_default(size=64), anchor="mm")
    assert scan_marking(arm) == {"lens_width": 52, "bridge": 18, "temple_length": 140}
