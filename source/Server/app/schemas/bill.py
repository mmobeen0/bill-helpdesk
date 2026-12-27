"""Bill models: what the model returns and the cleaned Level 1 result."""

from typing import Literal

from pydantic import BaseModel, Field

Number = int | float
Provider = Literal["KE", "LESCO", "IESCO"]
ChargeType = Literal[
    "energy",
    "fixed",
    "fpa",
    "quarterly_adjustment",
    "surcharge",
    "meter_rent",
    "subsidy",
    "other",
]
TaxType = Literal["gst", "electricity_duty", "income_tax", "municipal_tax", "other_tax"]


class RawCharge(BaseModel):
    """A charge line as printed."""

    type: ChargeType
    amount: str | None


class RawTax(BaseModel):
    """A tax line as printed."""

    type: TaxType
    amount: str | None


class HistoryEntry(BaseModel):
    """One row of the printed consumption history."""

    month: str
    units: str | None
    billed_amount: str | None
    payment: str | None


class LateSurcharge(BaseModel):
    """A late payment tier as printed."""

    label: str
    surcharge: str | None
    payable: str | None


class RawBill(BaseModel):
    """Structured output requested from Gemini. Values are kept as printed."""

    is_electricity_bill: bool
    provider: str | None
    tariff: str | None
    sanctioned_load_kw: str | None
    bill_month: str | None
    reading_date: str | None
    issue_date: str | None
    due_date: str | None
    previous_reading: str | None
    current_reading: str | None
    units_consumed: str | None
    charges: list[RawCharge]
    total_charges: str | None
    taxes: list[RawTax]
    total_taxes: str | None
    current_bill: str | None
    arrears: str | None
    payable_within_due_date: str | None
    payable_after_due_date: str | None
    multiplying_factor: str | None
    history: list[HistoryEntry]
    late_surcharges: list[LateSurcharge]
    fuel_adjustment_month: str | None
    is_net_metered: bool | None
    net_metering_evidence: str | None


class Charge(BaseModel):
    """A cleaned charge line."""

    type: ChargeType
    amount: Number


class Tax(BaseModel):
    """A cleaned tax line."""

    type: TaxType
    amount: Number


class Level1(BaseModel):
    """The Level 1 JSON defined in section 5.1 of the guide."""

    provider: Provider | None = None
    tariff: str | None = None
    sanctioned_load_kw: Number | None = None
    bill_month: str | None = None
    reading_date: str | None = None
    issue_date: str | None = None
    due_date: str | None = None
    previous_reading: Number | None = None
    current_reading: Number | None = None
    units_consumed: Number | None = None
    charges: list[Charge] = Field(default_factory=list)
    total_charges: Number | None = None
    taxes: list[Tax] = Field(default_factory=list)
    total_taxes: Number | None = None
    current_bill: Number | None = None
    arrears: Number | None = None
    payable_within_due_date: Number | None = None
    payable_after_due_date: Number | None = None


class MonthUsage(BaseModel):
    """A cleaned history row."""

    month: str
    units: Number | None = None
    billed_amount: Number | None = None
    payment: Number | None = None


class Supplement(BaseModel):
    """Extra bill values needed for answers and checks."""

    multiplying_factor: Number | None = None
    history: list[MonthUsage] = Field(default_factory=list)
    late_surcharges: list[LateSurcharge] = Field(default_factory=list)
    fuel_adjustment_month: str | None = None
    is_net_metered: bool | None = None
    net_metering_evidence: str | None = None


class BillRecord(BaseModel):
    """Everything extracted from one bill."""

    level1: Level1
    supplement: Supplement
