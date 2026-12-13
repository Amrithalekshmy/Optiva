from dataclasses import dataclass
from io import BytesIO

import cv2 as cv
import numpy as np
from PIL import Image

# The API limits simultaneous scans; keep OpenCV from spawning a thread pool per request.
cv.setNumThreads(1)

Box = tuple[int, int, int, int]

@dataclass
class FrameVision:
    outline: Box
    lenses: tuple[Box, Box]
    image_size: tuple[int, int]
    shape: str
    colour: str
    asset: bytes

def frame_colour(pixels: np.ndarray):
    hsv = cv.cvtColor(pixels.reshape(-1, 1, 3), cv.COLOR_RGB2HSV).reshape(-1, 3)
    saturation, value = np.median(hsv[:, 1:], axis=0)
    if value < 70:
        return "Black"
    if saturation < 35:
        return "White" if value > 210 else "Grey"
    hue_bins = np.bincount(hsv[:, 0] // 10, minlength=18)
    hue = 10 * int(hue_bins.argmax()) + 5
    if hue < 35:
        return "Brown" if value < 175 else "Gold" if hue >= 15 else "Red"
    if hue < 85:
        return "Green"
    if hue < 135:
        return "Blue"
    return "Purple" if hue < 165 else "Red"

def frame_shape(contour, box: Box):
    _, _, width, height = box
    ratio = width / height
    fill = cv.contourArea(contour) / (width * height)
    if 0.88 <= ratio <= 1.2 and fill < 0.83:
        return "Round"
    if fill >= 0.80:
        return "Rectangle" if ratio > 1.25 else "Square"
    return "Other"

def paired_lenses(contours, hierarchy, outer_idx, outer: Box):
    x, y, width, height = outer
    left = []
    right = []
    for index, contour in enumerate(contours):
        if hierarchy[index][3] != outer_idx:
            continue
        bx, by, bw, bh = cv.boundingRect(contour)
        if not (0.20 <= bw / width <= 0.50 and 0.45 <= bh / height < 0.96):
            continue
        target = left if bx + bw / 2 < x + width / 2 else right
        target.append((cv.contourArea(contour), (bx, by, bw, bh), contour))
    if not left or not right:
        return None
    left_lens = max(left, key=lambda candidate: candidate[0])
    right_lens = max(right, key=lambda candidate: candidate[0])
    a, b = left_lens[1], right_lens[1]
    if (a[0] + a[2] > b[0] or abs((a[1] + a[3] / 2) - (b[1] + b[3] / 2)) > height * 0.14
            or min(a[2], b[2]) / max(a[2], b[2]) < 0.80 or min(a[3], b[3]) / max(a[3], b[3]) < 0.80):
        return None
    return left_lens, right_lens

def analyze_front(image: Image.Image) -> tuple[FrameVision | None, list[str]]:
    if min(image.size) < 220:
        return None, ["Use a sharper front photo at least 220 pixels high and wide."]
    image.thumbnail((900, 900))
    rgb = np.asarray(image)
    height, width = rgb.shape[:2]
    gray = cv.cvtColor(rgb, cv.COLOR_RGB2GRAY)
    if cv.Laplacian(gray, cv.CV_64F).var() < 18:
        return None, ["The photo looks blurred or low contrast. Try a plain, well-lit background."]
    if np.percentile(gray, 75) < 40:
        return None, ["The photo looks too dark. Retake it in even light."]

    margin = max(6, round(min(width, height) * 0.025))
    mask = np.zeros((height, width), np.uint8)
    rectangle = (margin, margin, width - 2 * margin, height - 2 * margin)
    models = [np.zeros((1, 65), np.float64) for _ in range(2)]
    cv.grabCut(rgb, mask, rectangle, *models, 3, cv.GC_INIT_WITH_RECT)
    foreground = (mask & 1).astype(np.uint8)
    foreground = cv.morphologyEx(foreground, cv.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    contours, hierarchy = cv.findContours(foreground, cv.RETR_CCOMP, cv.CHAIN_APPROX_SIMPLE)
    if hierarchy is None:
        return None, ["No clear frame boundary was found. Try a plain, contrasting background."]
    hierarchy = hierarchy[0]
    outer_idx = max((i for i in range(len(contours)) if hierarchy[i][3] == -1),
                    key=lambda i: cv.contourArea(contours[i]), default=None)
    if outer_idx is None:
        return None, ["No clear frame boundary was found."]
    outer = cv.boundingRect(contours[outer_idx])
    x, y, w, h = outer
    if (not 0.33 * width <= w <= 0.96 * width or not 1.6 <= w / h <= 5.5
            or x <= margin + 1 or y <= margin + 1
            or x + w >= width - margin - 1 or y + h >= height - margin - 1):
        return None, ["The frame looks cropped, tilted or too small. Leave space on all sides and shoot straight on."]
    lenses = paired_lenses(contours, hierarchy, outer_idx, outer)
    if lenses is None:
        return None, ["Both lens openings could not be traced reliably. Reduce reflections or enter measurements manually."]

    alpha = np.zeros_like(mask)
    cv.drawContours(alpha, contours, outer_idx, 255, cv.FILLED)
    for _, _, lens in lenses:
        cv.drawContours(alpha, [lens], 0, 0, cv.FILLED)
    alpha[foreground == 0] = 0
    rgba = np.dstack((rgb, alpha))
    rgba[alpha == 0, :3] = 0
    output = BytesIO()
    Image.fromarray(rgba[y:y + h, x:x + w]).save(output, format="PNG")
    shape = frame_shape(lenses[0][2], lenses[0][1])
    if shape != frame_shape(lenses[1][2], lenses[1][1]):
        shape = "Other"
    return FrameVision(outer, (lenses[0][1], lenses[1][1]), (width, height),
                       shape, frame_colour(rgb[alpha == 255]), output.getvalue()), []

def preview_geometry(vision: FrameVision):
    x, y, width, height = vision.outline
    eyes = [[lx + lw / 2 - x, ly + lh / 2 - y] for lx, ly, lw, lh in vision.lenses]
    return {"width": width, "height": height, "eyes": eyes}

def estimate_dimensions(vision: FrameVision, lens_width: float):
    left, right = vision.lenses
    pixels_per_mm = ((left[2] + right[2]) / 2) / lens_width
    skew = abs(left[2] - right[2]) / max(left[2], right[2])
    estimates = {}
    for field, pixels, bounds in (("frame_width", vision.outline[2], (65, 200)),
                                  ("lens_height", (left[3] + right[3]) / 2, (12, 85))):
        value = round(pixels / pixels_per_mm, 1)
        if bounds[0] <= value <= bounds[1]:
            estimates[field] = {"value": value, "uncertainty_mm": round(max(2.0, value * skew + 2 / pixels_per_mm), 1)}
    return estimates
