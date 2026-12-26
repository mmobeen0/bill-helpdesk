"""The four bill checks and the case status from section 7.2 of the guide."""

from typing import Literal

from pydantic import BaseModel

from app.schemas.bill import BillRecord, Level1, Number

TOLERANCE = 1.0
CheckStatus = Literal["match", "mismatch", "cant_check"]
CaseStatus = Literal["Ready", "Needs review"]


class CheckResult(BaseModel):
    """Outcome of one comparison."""

    name: str
    status: CheckStatus
    computed: Number | None = None
    printed: Number | None = None
    detail: str


def _compare(
    name: str, label: str, computed: Number | None, printed: Number | None, why: str
) -> CheckResult:
    if computed is None or printed is None:
        return CheckResult(
            name=name,
            status="cant_check",
            computed=computed,
            printed=printed,
            detail=why if computed is None else "The printed value is not available.",
        )
    computed = round(computed, 2)
    matches = abs(computed - printed) <= TOLERANCE + 1e-9
    suffix = "" if matches else " Please review these lines on the bill."
    return CheckResult(
        name=name,
        status="match" if matches else "mismatch",
        computed=computed,
        printed=printed,
        detail=f"{label} gives {computed}; the bill shows {printed}.{suffix}",
    )


def _units(record: BillRecord) -> CheckResult:
    bill = record.level1
    factor = record.supplement.multiplying_factor or 1
    computed = None
    if bill.current_reading is not None and bill.previous_reading is not None:
        computed = (bill.current_reading - bill.previous_reading) * factor
    label = "Current minus previous reading"
    if factor != 1:
        label = f"{label} times MF {factor}"
    return _compare(
        "Units", label, computed, bill.units_consumed, "A meter reading is missing."
    )


def _total(bill: Level1) -> Number | None:
    if bill.total_charges is None or bill.total_taxes is None:
        return None
    return bill.total_charges + bill.total_taxes


def run_checks(record: BillRecord) -> list[CheckResult]:
    """Compare the printed values with each other."""
    bill = record.level1
    charges = sum(line.amount for line in bill.charges) if bill.charges else None
    taxes = sum(line.amount for line in bill.taxes) if bill.taxes else None
    return [
        _units(record),
        _compare(
            "Charges",
            "The sum of charge lines",
            charges,
            bill.total_charges,
            "No charge lines were read.",
        ),
        _compare(
            "Taxes",
            "The sum of tax lines",
            taxes,
            bill.total_taxes,
            "No tax breakdown is printed or readable.",
        ),
        _compare(
            "Current bill",
            "Total charges plus total taxes",
            _total(bill),
            bill.current_bill,
            "A charges or taxes total is missing.",
        ),
    ]


def case_status(record: BillRecord, checks: list[CheckResult]) -> CaseStatus:
    """Decide whether staff need to review the case."""
    bill = record.level1
    needs_review = (
        any(check.status == "mismatch" for check in checks)
        or bill.due_date is None
        or bill.payable_within_due_date is None
    )
    return "Needs review" if needs_review else "Ready"
