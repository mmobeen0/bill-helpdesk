from app.schemas.bill import BillRecord, Level1, MonthUsage, Supplement
from app.services.checks import case_status, run_checks
from app.services.facts import compute_facts


def record(**level1: object) -> BillRecord:
    return BillRecord(level1=Level1.model_validate(level1), supplement=Supplement())


def test_empty_bill_cannot_be_checked_and_needs_review() -> None:
    bill = record()
    checks = run_checks(bill)
    assert {check.status for check in checks} == {"cant_check"}
    assert case_status(bill, checks) == "Needs review"
    assert compute_facts(bill) == {}


def test_checks_allow_one_rupee_and_apply_factor() -> None:
    bill = record(
        previous_reading=10,
        current_reading=20,
        units_consumed=20,
        total_charges=100,
        total_taxes=10,
        current_bill=111,
        due_date="2026-04-21",
        payable_within_due_date=111,
    )
    bill.supplement.multiplying_factor = 2
    checks = {check.name: check for check in run_checks(bill)}
    assert checks["Units"].status == "match"
    assert checks["Current bill"].status == "match"
    assert case_status(bill, list(checks.values())) == "Ready"


def test_mismatch_needs_review() -> None:
    bill = record(total_charges=100, total_taxes=10, current_bill=150)
    assert run_checks(bill)[3].status == "mismatch"


def test_fpa_printed_outside_the_subtotal_is_not_a_mismatch() -> None:
    bill = record(
        charges=[{"type": "energy", "amount": 2636}, {"type": "fpa", "amount": 172}],
        total_charges=2636,
    )
    assert run_checks(bill)[1].status == "match"


def test_fpa_and_its_taxes_outside_the_current_bill() -> None:
    bill = record(
        charges=[{"type": "energy", "amount": 1408}, {"type": "fpa", "amount": 193.6}],
        total_charges=1601.6,
        taxes=[
            {"type": "gst", "amount": 256},
            {"type": "gst", "amount": 35},
            {"type": "electricity_duty", "amount": 14.5},
            {"type": "electricity_duty", "amount": 2.9},
        ],
        total_taxes=308.4,
        current_bill=1678.5,
    )
    assert run_checks(bill)[3].status == "match"
    bill.level1.current_bill = 1600
    assert run_checks(bill)[3].status == "mismatch"


def test_facts_from_history() -> None:
    bill = record(
        bill_month="2026-04",
        units_consumed=151,
        current_bill=3020,
        total_taxes=302,
        payable_within_due_date=3020,
        payable_after_due_date=3320,
    )
    months = {
        "2025-04": 141,
        "2025-05": 138,
        "2025-07": 239,
        "2025-12": 124,
        "2026-02": 88,
        "2026-03": 115,
    }
    bill.supplement.history = [
        MonthUsage(month=month, units=units, billed_amount=1000, payment=1000)
        for month, units in months.items()
    ]
    facts = compute_facts(bill)
    assert facts["highest_in_last_12_months"] == {"month": "2025-07", "units": 239}
    assert facts["same_month_last_year"] == {
        "month": "2025-04",
        "units": 141,
        "difference": 10,
        "percent_change": 7.09,
    }
    assert facts["summer_minus_winter"] == {
        "total_units": 27,
        "average_units_per_month": 133,
    }
    assert facts["extra_if_paid_late"] == 300
    assert facts["cost_per_unit_including_taxes"] == 20
    assert facts["current_bill_before_taxes"] == 2718


def test_months_without_money_values_are_not_reported_as_unpaid() -> None:
    bill = record(bill_month="2026-04")
    bill.supplement.history = [
        MonthUsage(month="2025-12", units=124),
        MonthUsage(month="2026-02", billed_amount=900),
        MonthUsage(month="2026-03", billed_amount=1000, payment=1000),
        MonthUsage(month="2026-04", units=151),
    ]
    payments = compute_facts(bill)["payment_history"]
    assert payments == {
        "months_shown": 2,
        "months_with_a_payment": ["2026-03"],
        "months_without_a_payment": ["2026-02"],
        "months_paid_less_than_billed": [],
    }
