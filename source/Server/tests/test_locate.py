from app.schemas.bill import BillRecord, Charge, Level1, Supplement
from app.schemas.ocr import OcrLine
from app.services.locate import locate_fields


def line(text: str, left: float, top: float, width: float = 100) -> OcrLine:
    return OcrLine(page=1, text=text, bbox=(left, top, left + width, top + 20))


def record(**values: object) -> BillRecord:
    return BillRecord(level1=Level1.model_validate(values), supplement=Supplement())


def test_label_on_the_same_row_settles_repeated_values() -> None:
    lines = [
        line("Net Electricity Charges", 0, 0),
        line("1243", 300, 0),
        line("Previous Dues", 0, 100),
        line("1,243", 300, 100),
    ]
    found = locate_fields(record(total_charges=1243, arrears=1243), lines)
    assert found["total_charges"][0].bbox[1] == 0
    assert found["arrears"][0].bbox[1] == 100


def test_label_above_a_column_value() -> None:
    lines = [
        line("PREVIOUS READING", 0, 0),
        line("58", 20, 30),
        line("58", 500, 300),
    ]
    found = locate_fields(record(previous_reading=58), lines)
    assert [box.bbox[0] for box in found["previous_reading"]] == [20]


def test_amounts_dates_and_values_inside_a_line() -> None:
    lines = [line("Subsidies 1,393", 0, 0, 150), line("Issue Date: 06-Apr-2026", 0, 50)]
    found = locate_fields(
        record(charges=[Charge(type="subsidy", amount=-1393)], issue_date="2026-04-06"),
        lines,
    )
    assert found["charges.0"][0].bbox == (100, 0, 150, 20)
    assert found["issue_date"][0].bbox[0] > 0


def test_payable_amounts_are_not_read_as_dates() -> None:
    lines = [line("Grand Total", 0, 0), line("1649", 300, 0)]
    found = locate_fields(record(payable_within_due_date=1649), lines)
    assert found["payable_within_due_date"][0].bbox[0] == 300


def test_dates_are_not_amounts_and_small_values_need_a_label() -> None:
    lines = [line("28 SEP 26", 0, 0), line("0", 0, 100), line("0", 0, 200)]
    found = locate_fields(record(units_consumed=28, arrears=0), lines)
    assert found == {}
