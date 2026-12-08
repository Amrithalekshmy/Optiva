from io import BytesIO
import os
from shutil import which

import pytest
from PIL import Image, ImageDraw, ImageFont

from optiva.ocr import Word
from optiva.rx_scan import extract_rows, read_value, scan_prescription

def test_numerical_scanner_keeps_missing_and_ambiguous_powers_blank():
    assert read_value("sphere", "PLANO") == 0
    assert read_value("sphere", "1.25") is None
    assert read_value("sphere", "−1,25") == -1.25
    assert read_value("axis", "0") is None
    assert read_value("cylinder", "-0.30") is None
    word = lambda value, x, y, confidence=91: Word(value, x, y, 40, 20, confidence)
    rows, _ = extract_rows([
        [word("SPH", 100, 10), word("CYL", 220, 10), word("AXIS", 340, 10)],
        [word("OD", 10, 50), word("-1.50", 100, 50), word("90", 340, 50)],
        [word("OS", 10, 90), word("-1.25", 100, 90, confidence=12), word("0.00", 220, 90)],
    ])
    assert rows == [("right", "sphere", -1.5), ("right", "axis", 90), ("left", "cylinder", 0)]

def synthetic_prescription():
    image = Image.new("RGB", (900, 370), "white")
    draw = ImageDraw.Draw(image)
    font = ImageFont.load_default(size=42)
    for row, y in ((("Eye", "SPH", "CYL", "AXIS"), 80),
                   (("OD", "-1.50", "-0.50", "90"), 155),
                   (("OS", "-1.25", "0.00", ""), 230)):
        for x, word in zip((90, 300, 500, 700), row):
            draw.text((x, y), word, fill="black", font=font, anchor="mm")
    return image

@pytest.mark.parametrize("format", ["PNG", "PDF"])
def test_real_tesseract_keeps_blank_cells_in_image_and_pdf(format):
    if not which(os.environ.get("TESSERACT_CMD", "tesseract")):
        pytest.skip("Tesseract is required to run the real OCR integration test")
    uploaded = BytesIO()
    synthetic_prescription().save(uploaded, format=format, resolution=120)
    result = scan_prescription(uploaded.getvalue())
    assert result["eyes"] == {
        "right": {"sphere": -1.5, "cylinder": -0.5, "axis": 90, "add": None},
        "left": {"sphere": -1.25, "cylinder": 0, "axis": None, "add": None},
    }
