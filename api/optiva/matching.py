from typing import Literal

from .models import Eye, Prescription
from .rx_models import ConfirmedPrescription

Status = Literal["potential", "incompatible", "new_lenses", "unknown"]
RANK: dict[Status, int] = {"potential": 0, "new_lenses": 1, "unknown": 2, "incompatible": 3}

def standard_power(eye: Eye):
    cylinder = eye.cylinder
    if cylinder is None or (bool(cylinder) != (eye.axis is not None)):
        return None
    sphere, axis = eye.sphere, eye.axis
    if cylinder > 0 and axis is not None:
        sphere += cylinder
        cylinder = -cylinder
        axis = (axis + 89) % 180 + 1
    return sphere, cylinder, axis, eye.add

def explain(buyer: ConfirmedPrescription | None, lens_type: str, seller: Prescription | None) -> Status:
    if lens_type == "Frame only":
        return "new_lenses"
    if buyer is None or seller is None or seller.has_prism is not False or buyer.has_prism or lens_type == "Unknown":
        return "unknown"
    pairs = [(standard_power(getattr(buyer, side)), standard_power(getattr(seller, side)))
             for side in ("right", "left")]
    if any(b is None or s is None for b, s in pairs):
        return "unknown"
    if lens_type != "Single vision" and any(eye.add is None for eye in (seller.right, seller.left)):
        return "unknown"
    if lens_type == "Single vision" and any(eye.add is not None for eye in (seller.right, seller.left)):
        return "unknown"
    if buyer.lens_type != lens_type or any(b != s for b, s in pairs):
        return "incompatible"
    # Multifocal designs depend on fitting information this comparison does not have.
    return "potential" if lens_type == "Single vision" else "unknown"
