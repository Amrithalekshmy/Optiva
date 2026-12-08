import csv
import os
import subprocess
from dataclasses import dataclass
from io import BytesIO, StringIO
from threading import BoundedSemaphore

from fastapi import HTTPException
from PIL import Image, ImageOps

scan_slots = BoundedSemaphore(2)

@dataclass(frozen=True)
class Word:
    text: str
    x: int
    y: int
    width: int
    height: int
    confidence: float

    @property
    def center(self):
        return self.x + self.width / 2

def recognize(image: Image.Image, page_mode: int = 6) -> list[list[Word]]:
    prepared = ImageOps.autocontrast(image.convert("L"))
    payload = BytesIO()
    prepared.save(payload, format="PNG")
    try:
        result = subprocess.run(
            [os.environ.get("TESSERACT_CMD", "tesseract"), "stdin", "stdout",
             "-l", "eng", "--psm", str(page_mode), "tsv"],
            input=payload.getvalue(), capture_output=True, timeout=6, check=True,
            env={
                **{name: os.environ[name] for name in (
                    "PATH", "SYSTEMROOT", "WINDIR", "LANG", "TESSDATA_PREFIX", "LD_LIBRARY_PATH",
                ) if name in os.environ},
                "OMP_THREAD_LIMIT": "1",
            },
        )
    except (OSError, subprocess.CalledProcessError):
        raise HTTPException(503, "Scanning is unavailable. You can enter the values manually.") from None
    except subprocess.TimeoutExpired:
        raise HTTPException(422, "Scanning took too long. Try a clearer crop or enter values manually.") from None

    lines: dict[tuple[str, ...], list[Word]] = {}
    for row in csv.DictReader(StringIO(result.stdout.decode("utf-8", "replace")), delimiter="\t"):
        if row.get("level") != "5" or not (row.get("text") or "").strip():
            continue
        key = tuple(row[field] for field in ("block_num", "par_num", "line_num"))
        lines.setdefault(key, []).append(Word(
            row["text"].strip(), int(row["left"]), int(row["top"]),
            int(row["width"]), int(row["height"]), float(row["conf"]),
        ))
    return list(lines.values())
