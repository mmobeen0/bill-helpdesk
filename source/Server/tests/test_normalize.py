import pytest

from app.schemas.bill import RawBill
from app.services.normalize import (
    parse_date,
    parse_month,
    parse_number,
    parse_provider,
    to_record,
)
from tests.conftest import RAW_BILL


@pytest.mark.parametrize(
    ("printed", "expected"),
    [
        ("Rs. 19,964", 19964),
        ("38209CR", -38209),
        ("Rs. -0.53", -0.53),
        ("2,860.62", 2860.62),
        ("(45)", -45),
        ("3 kW", 3),
        ("1,000/-", 1000),
        ("0", 0),
        ("", None),
        ("N/A", None),
        ("12 34 ab", None),
        (None, None),
    ],
)
def test_parse_number(printed: str | None, expected: float | None) -> None:
    assert parse_number(printed) == expected


@pytest.mark.parametrize(
    "printed",
    ["22nd Sep 2026", "22 SEP 26", "22-09-2026", "22/09/26", "22 Sept 2026"],
)
def test_parse_date(printed: str) -> None:
    assert parse_date(printed) == "2026-09-22"


@pytest.mark.parametrize(
    "printed", ["MAR 2026", "Mar-26", "Mar26", "March 2026", "03/26", "2026-03"]
)
def test_parse_month(printed: str) -> None:
    assert parse_month(printed) == "2026-03"


def test_unreadable_values_become_null() -> None:
    assert parse_date("31-02-2026") is None
    assert parse_month("soon") is None
    assert parse_provider("WAPDA") is None
    assert parse_provider("KESC") == "KE"


def test_record_drops_zero_lines_and_keeps_signs() -> None:
    record = to_record(RawBill.model_validate(RAW_BILL))
    assert [line.type for line in record.level1.charges] == ["energy"]
    assert record.level1.arrears == -0.53
    assert record.level1.bill_month == "2026-04"
    assert record.supplement.history[0].month == "2026-03"


def test_subsidy_is_negative() -> None:
    raw = {**RAW_BILL, "charges": [{"type": "subsidy", "amount": "3,332"}]}
    record = to_record(RawBill.model_validate(raw))
    assert record.level1.charges[0].amount == -3332


def test_chart_and_table_rows_of_a_month_are_merged() -> None:
    history = [
        {"month": "Jun", "units": None, "billed_amount": None, "payment": None},
        {"month": "Jun-26", "units": "261", "billed_amount": None, "payment": None},
        {
            "month": "06/26",
            "units": None,
            "billed_amount": "12,866.40",
            "payment": "12866.00",
        },
    ]
    record = to_record(RawBill.model_validate({**RAW_BILL, "history": history}))
    [june] = record.supplement.history
    assert (june.units, june.billed_amount, june.payment) == (261, 12866.4, 12866)
