import pytest
from pydantic import ValidationError

from optiva.matching import explain, standard_power
from optiva.models import Eye, Prescription
from optiva.rx_models import ConfirmedPrescription

RX = {"right": {"sphere": -2, "cylinder": -1, "axis": 180}, "left": {"sphere": -1.5, "cylinder": 0}}
BUYER = ConfirmedPrescription(**RX, lens_type="Single vision", has_prism=False, confirmed=True)

def test_matching_accounts_for_plus_and_minus_cylinder_transposition():
    seller = Prescription(right={"sphere": -3, "cylinder": 1, "axis": 90}, left=RX["left"], has_prism=False)
    assert standard_power(seller.right) == (-2, -1, 180, None)
    assert explain(BUYER, "Single vision", seller) == "potential"
    seller.right.axis = 89
    assert explain(BUYER, "Single vision", seller) == "incompatible"

def test_matching_does_not_assume_unshared_or_unknown_information():
    assert explain(BUYER, "Frame only", None) == "new_lenses"
    assert explain(BUYER, "Single vision", None) == "unknown"
    assert explain(BUYER, "Single vision", Prescription(**RX)) == "unknown"
    assert explain(BUYER, "Single vision",
                   Prescription(right=Eye(sphere=-2), left=RX["left"], has_prism=False)) == "unknown"
    assert explain(BUYER.model_copy(update={"has_prism": True}), "Single vision",
                   Prescription(**RX, has_prism=False)) == "unknown"

def test_confirmation_requires_explicit_values():
    with pytest.raises(ValidationError):
        ConfirmedPrescription(right={"sphere": -2}, left=RX["left"], lens_type="Single vision", has_prism=False, confirmed=True)
    with pytest.raises(ValidationError):
        ConfirmedPrescription(**RX, lens_type="Progressive", has_prism=False, confirmed=True)
    with pytest.raises(ValidationError):
        ConfirmedPrescription(**RX, lens_type="Single vision", has_prism=False, confirmed=False)
