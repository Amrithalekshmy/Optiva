from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints, field_validator

Condition = Literal["Like new", "Very good", "Good", "Fair"]
Shape = Literal["Round", "Square", "Rectangle", "Cat-eye", "Other"]
LensType = Literal["Frame only", "Single vision", "Progressive", "Bifocal", "Unknown"]
Sort = Literal["newest", "price-asc", "price-desc"]
Password = Annotated[str, StringConstraints(min_length=12, max_length=128, strip_whitespace=False)]

class Input(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    @field_validator("*", mode="before")
    @classmethod
    def reject_nul(cls, value):
        if isinstance(value, str) and "\x00" in value:
            raise ValueError("Text cannot contain a NUL character.")
        return value

class Credentials(Input):
    email: EmailStr
    password: Password

class Registration(Credentials):
    display_name: str = Field(min_length=2, max_length=60)

class Profile(Input):
    display_name: str = Field(min_length=2, max_length=60)
    city: str = Field(max_length=80)
    bio: str = Field(max_length=400)

class Eye(Input):
    sphere: float = Field(ge=-30, le=30, multiple_of=0.25)
    cylinder: float | None = Field(default=None, ge=-15, le=15, multiple_of=0.25)
    axis: int | None = Field(default=None, ge=1, le=180)
    add: float | None = Field(default=None, ge=0.25, le=5, multiple_of=0.25)

class Prescription(Input):
    right: Eye
    left: Eye
    has_prism: bool | None = None

class ListingInput(Input):
    title: str = Field(min_length=3, max_length=80)
    brand: str = Field(min_length=1, max_length=50)
    description: str = Field(min_length=10, max_length=1200)
    price: int = Field(ge=1, le=100000)
    condition: Condition
    shape: Shape
    lens_type: LensType
    prescription: Prescription | None = None
    share_prescription: bool = False

class Message(Input):
    body: str = Field(min_length=3, max_length=1000)
