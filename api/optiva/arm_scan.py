import re

from PIL import Image

from .ocr import recognize

MARKING = re.compile(r"(?<![A-Z0-9])([2-8]\d)(?:\s*(?:[□▢▫◻|xX-]|\[\s*\])\s*|\s+)([1-3]\d)\s*[- ]\s*([7-9]\d|1[0-8]\d|190)(?![A-Z0-9])")

def parse_markings(lines: list[str]):
    sizes = set()
    for line in lines:
        for width, bridge, temple in MARKING.findall(line):
            candidate = (int(width), int(bridge), int(temple))
            if candidate[0] <= 85:
                sizes.add(candidate)
    if len(sizes) != 1:
        return {}
    width, bridge, temple = sizes.pop()
    return {"lens_width": width, "bridge": bridge, "temple_length": temple}

def scan_marking(arm: Image.Image):
    if arm.width < arm.height:
        arm = arm.transpose(Image.Transpose.ROTATE_90)
    lines = recognize(arm, page_mode=11)
    return parse_markings([" ".join(word.text for word in line if word.confidence >= 45) for line in lines])
