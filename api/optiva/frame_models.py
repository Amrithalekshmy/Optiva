from typing import Literal
from uuid import UUID

from pydantic import Field, model_validator

from .models import Input

class FrameDimensions(Input):
    lens_width: float | None = Field(default=None, ge=20, le=85, multiple_of=0.1)
    bridge: float | None = Field(default=None, ge=6, le=40, multiple_of=0.1)
    temple_length: float | None = Field(default=None, ge=70, le=190, multiple_of=0.1)
    frame_width: float | None = Field(default=None, ge=65, le=200, multiple_of=0.1)
    lens_height: float | None = Field(default=None, ge=12, le=85, multiple_of=0.1)

class FrameDetails(FrameDimensions):
    colour: str | None = Field(default=None, max_length=32)
    scan_id: UUID | None = None

class ComfortableFrame(FrameDimensions):
    label: str = Field(default="My comfortable pair", min_length=1, max_length=60)

    @model_validator(mode="after")
    def check_measurements(self):
        if not any(value is not None for name, value in self if name != "label"):
            raise ValueError("Enter at least one measurement.")
        return self

class MeasurementSource(Input):
    source: Literal["manual", "arm_marking", "photo_estimate"]
    uncertainty_mm: float | None = None
