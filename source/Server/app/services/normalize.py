"""Deterministic cleanup of printed values. Amounts are never recalculated."""

import re
from datetime import datetime

from app.schemas.bill import (
    BillRecord,
    Charge,
    Level1,
    MonthUsage,
    Number,
    Provider,
    RawBill,
    Supplement,
    Tax,
)

DATE_FORMATS = (
    "%Y-%m-%d",
    "%d-%m-%Y",
    "%d-%m-%y",
    "%d-%b-%Y",
    "%d-%b-%y",
    "%d-%B-%Y",
    "%d-%B-%y",
)
MONTH_FORMATS = ("%Y-%m", "%b-%Y", "%b-%y", "%B-%Y", "%B-%y", "%m-%Y", "%m-%y")
CURRENCY = re.compile(r"(?i)\b(rs\.?|pkr|kwh|kw|units?)(?![a-z])|/-|=")


def parse_number(value: str | None) -> Number | None:
    """Turn a printed amount into a number; `CR` and minus signs are negative."""
    if value is None:
        return None
    text = CURRENCY.sub("", value).replace(",", "").strip()
    negative = bool(re.search(r"(?i)cr\b|cr$", text))
    text = re.sub(r"(?i)(cr|dr)\.?", "", text).strip()
    if text.startswith("(") and text.endswith(")"):
        negative, text = True, text[1:-1]
    if text.startswith("-") or text.endswith("-"):
        negative, text = True, text.strip("-")
    text = text.replace(" ", "").lstrip("+")
    if not re.fullmatch(r"\d+(\.\d*)?|\.\d+", text):
        return None
    number = float(text)
    number = -number if negative else number
    return int(number) if number.is_integer() else number


def _parse_time(value: str, formats: tuple[str, ...]) -> datetime | None:
    text = re.sub(r"(?i)(\d)(st|nd|rd|th)\b", r"\1", value.strip())
    text = re.sub(r"(?i)\bsept\b", "sep", text)
    text = re.sub(r"(?i)^([a-z]+)(\d)", r"\1-\2", text)
    text = re.sub(r"[\s/.,']+", "-", text).strip("-")
    for date_format in formats:
        try:
            return datetime.strptime(text, date_format)
        except ValueError:
            continue
    return None


def parse_date(value: str | None) -> str | None:
    """Turn a printed day-first date into `YYYY-MM-DD`."""
    if value is None:
        return None
    parsed = _parse_time(value, DATE_FORMATS)
    return parsed.strftime("%Y-%m-%d") if parsed else None


def parse_month(value: str | None) -> str | None:
    """Turn a printed month into `YYYY-MM`."""
    if value is None:
        return None
    parsed = _parse_time(value, MONTH_FORMATS)
    if parsed:
        return parsed.strftime("%Y-%m")
    day = parse_date(value)
    return day[:7] if day else None


def parse_provider(value: str | None) -> Provider | None:
    """Map a printed company name to KE, LESCO or IESCO."""
    text = re.sub(r"[^A-Z]", "", (value or "").upper())
    if "LESCO" in text or "LAHOREELECTRIC" in text:
        return "LESCO"
    if "IESCO" in text or "ISLAMABADELECTRIC" in text:
        return "IESCO"
    if text in {"KE", "KESC"} or "KELECTRIC" in text or "KARACHIELECTRIC" in text:
        return "KE"
    return None


def _clean_text(value: str | None) -> str | None:
    text = (value or "").strip()
    return text if text and text.lower() not in {"null", "none", "n/a"} else None


def _level1(raw: RawBill) -> Level1:
    charges = []
    for line in raw.charges:
        amount = parse_number(line.amount)
        if not amount:
            continue
        if line.type == "subsidy":
            amount = -abs(amount)
        charges.append(Charge(type=line.type, amount=amount))
    taxes = [
        Tax(type=line.type, amount=amount)
        for line in raw.taxes
        if (amount := parse_number(line.amount))
    ]
    return Level1(
        provider=parse_provider(raw.provider),
        tariff=_clean_text(raw.tariff),
        sanctioned_load_kw=parse_number(raw.sanctioned_load_kw),
        bill_month=parse_month(raw.bill_month),
        reading_date=parse_date(raw.reading_date),
        issue_date=parse_date(raw.issue_date),
        due_date=parse_date(raw.due_date),
        previous_reading=parse_number(raw.previous_reading),
        current_reading=parse_number(raw.current_reading),
        units_consumed=parse_number(raw.units_consumed),
        charges=charges,
        total_charges=parse_number(raw.total_charges),
        taxes=taxes,
        total_taxes=parse_number(raw.total_taxes),
        current_bill=parse_number(raw.current_bill),
        arrears=parse_number(raw.arrears),
        payable_within_due_date=parse_number(raw.payable_within_due_date),
        payable_after_due_date=parse_number(raw.payable_after_due_date),
    )


def _history(raw: RawBill) -> list[MonthUsage]:
    """One row per month; a month may come from both a chart and a table."""
    rows: dict[str, MonthUsage] = {}
    for entry in raw.history:
        month = parse_month(entry.month)
        if month is None:
            continue
        found = {
            "units": parse_number(entry.units),
            "billed_amount": parse_number(entry.billed_amount),
            "payment": parse_number(entry.payment),
        }
        known = {key: value for key, value in found.items() if value is not None}
        row = rows.get(month, MonthUsage(month=month))
        rows[month] = row.model_copy(update=known)
    return [rows[month] for month in sorted(rows)]


def to_record(raw: RawBill) -> BillRecord:
    """Build the cleaned record from the model output."""
    supplement = Supplement(
        multiplying_factor=parse_number(raw.multiplying_factor),
        history=_history(raw),
        late_surcharges=raw.late_surcharges,
        fuel_adjustment_month=_clean_text(raw.fuel_adjustment_month),
        is_net_metered=raw.is_net_metered,
        net_metering_evidence=_clean_text(raw.net_metering_evidence),
    )
    return BillRecord(level1=_level1(raw), supplement=supplement)
