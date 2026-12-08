from typing import Literal

from pydantic import Field, model_validator

from .models import Eye, Input

OpticalType = Literal["Single vision", "Progressive", "Bifocal"]

class ConfirmedEye(Eye):
    cylinder: float = Field(ge=-15, le=15, multiple_of=0.25)

    @model_validator(mode="after")
    def axis_requires_cylinder(self):
        if bool(self.cylinder) != (self.axis is not None):
            raise ValueError("Enter an axis only when cylinder power is nonzero.")
        return self

class ConfirmedPrescription(Input):
    lens_type: OpticalType
    right: ConfirmedEye
    left: ConfirmedEye
    has_prism: bool
    confirmed: Literal[True]

    @model_validator(mode="after")
    def check_addition(self):
        needs_add = self.lens_type != "Single vision"
        if any((eye.add is not None) != needs_add for eye in (self.right, self.left)):
            raise ValueError("Addition is required for progressive and bifocal prescriptions only.")
        return self
