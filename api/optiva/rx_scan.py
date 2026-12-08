import re

from .document_images import document_pages
from .ocr import Word, recognize

FIELDS = {"SPH": "sphere", "SPHERE": "sphere", "CYL": "cylinder",
          "CYLINDER": "cylinder", "AXIS": "axis", "ADD": "add"}
EYES = {"OD": "right", "RIGHT": "right", "RE": "right", "OS": "left", "LEFT": "left", "LE": "left"}
RANGES = {"sphere": (-30, 30), "cylinder": (-15, 15), "add": (0.25, 5)}

def normalized(text):
    return text.strip(".:()").upper()

def read_value(field: str, text: str):
    text = text.replace("−", "-").replace("–", "-").replace(",", ".").strip()
    if field == "axis":
        if re.fullmatch(r"\d{1,3}°?", text) and 1 <= int(text.rstrip("°")) <= 180:
            return int(text.rstrip("°"))
        return None
    if field == "sphere" and text.upper() in {"PL", "PLANO"}:
        return 0.0
    if not re.fullmatch(r"[+-]?(?:\d{1,2}(?:\.\d{1,2})?|\.\d{1,2})", text):
        return None
    value = float(text)
    if value and field in {"sphere", "cylinder"} and text[0] not in "+-":
        return None
    low, high = RANGES[field]
    return value if low <= value <= high and (value * 4).is_integer() else None

def extract_rows(lines: list[list[Word]]):
    header: dict[str, Word] = {}
    values = []
    prism = False
    for line in sorted(lines, key=lambda words: min(word.y for word in words)):
        words = [word for word in line if word.confidence >= 55]
        prism |= any(normalized(word.text) == "PRISM" for word in words)
        columns = {FIELDS[normalized(word.text)]: word for word in words if normalized(word.text) in FIELDS}
        if "sphere" in columns and len(columns) >= 2:
            header = columns
            continue
        labels = [(index, EYES[normalized(word.text)]) for index, word in enumerate(words)
                  if normalized(word.text) in EYES]
        if not header or len(labels) != 1:
            continue
        eye_index, eye = labels[0]
        hits: dict[str, list[float | int]] = {}
        for word in words[eye_index + 1:]:
            distances = sorted((abs(word.center - anchor.center), name) for name, anchor in header.items())
            distance, field = distances[0]
            if distance > max(24, word.width, header[field].width) or distance >= distances[1][0] * 0.72:
                continue
            value = read_value(field, word.text)
            if value is not None:
                hits.setdefault(field, []).append(value)
        values.extend((eye, field, value) for field, candidates in hits.items() for value in candidates)
    return values, prism

def scan_prescription(data: bytes):
    candidates = {}
    prism = False
    for page in document_pages(data):
        rows, detected_prism = extract_rows(recognize(page))
        prism |= detected_prism
        for eye, field, value in rows:
            candidates.setdefault((eye, field), set()).add(value)
    extracted = {eye: {field: None for field in set(FIELDS.values())} for eye in ("right", "left")}
    warnings = []
    for (eye, field), values in candidates.items():
        if len(values) == 1:
            extracted[eye][field] = next(iter(values))
        else:
            warnings.append(f"Conflicting {field} readings for the {eye} eye were left blank.")
    if any(eye["sphere"] is None or eye["cylinder"] is None for eye in extracted.values()):
        warnings.append("Some powers could not be read. Compare every field with the original.")
    for name, eye in extracted.items():
        if eye["cylinder"] not in (None, 0) and eye["axis"] is None:
            warnings.append(f"Check the {name} eye axis on the original.")
        if eye["axis"] is not None and eye["cylinder"] in (None, 0):
            warnings.append(f"Check the {name} eye cylinder and axis on the original.")
    if prism:
        warnings.append("The document mentions prism. Check whether either eye has a prism correction.")
    return {"eyes": extracted, "warnings": warnings}
