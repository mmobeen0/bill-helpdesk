"""Figures computed in code so that the model never does arithmetic."""

from statistics import mean

from app.schemas.bill import BillRecord, Level1, MonthUsage, Number

SUMMER = ("06", "07", "08")
WINTER = ("12", "01", "02")
Facts = dict[str, object]


def _round(value: float) -> Number:
    rounded = round(value, 2)
    return int(rounded) if rounded == int(rounded) else rounded


def _shift(month: str, offset: int) -> str:
    year, number = (int(part) for part in month.split("-"))
    total = year * 12 + number - 1 + offset
    return f"{total // 12:04d}-{total % 12 + 1:02d}"


def _compare(current: Number, other: Number) -> Facts:
    result: Facts = {"difference": _round(current - other)}
    if other:
        result["percent_change"] = _round((current - other) / other * 100)
    return result


def _units_by_month(bill: Level1, history: list[MonthUsage]) -> dict[str, Number]:
    units = {row.month: row.units for row in history if row.units is not None}
    if bill.bill_month and bill.units_consumed is not None:
        units[bill.bill_month] = bill.units_consumed
    return dict(sorted(units.items()))


def _season(units: dict[str, Number], months: tuple[str, ...]) -> Facts | None:
    chosen: dict[str, Number] = {}
    for month, value in reversed(list(units.items())):
        number = month[5:]
        if number in months and all(key[5:] != number for key in chosen):
            chosen[month] = value
    if not chosen:
        return None
    return {
        "months": dict(sorted(chosen.items())),
        "total": _round(sum(chosen.values())),
        "average": _round(mean(chosen.values())),
    }


def _usage(bill: Level1, history: list[MonthUsage]) -> Facts:
    units = _units_by_month(bill, history)
    if not units:
        return {}
    facts: Facts = {"units_by_month": units}
    current = bill.units_consumed
    month = bill.bill_month
    recent = dict(list(units.items())[-12:])
    highest = max(recent, key=lambda key: recent[key])
    facts["highest_in_last_12_months"] = {"month": highest, "units": recent[highest]}
    previous = [value for key, value in units.items() if key != month][-12:]
    if previous:
        average: Facts = {
            "months_counted": len(previous),
            "average_units": _round(mean(previous)),
        }
        if current is not None:
            average["current_vs_average"] = _compare(current, mean(previous))
        facts["average_of_previous_months"] = average
    if month and current is not None:
        last_year = _shift(month, -12)
        if last_year in units:
            facts["same_month_last_year"] = {
                "month": last_year,
                "units": units[last_year],
                **_compare(current, units[last_year]),
            }
        last_month = _shift(month, -1)
        if last_month in units:
            facts["previous_month"] = {
                "month": last_month,
                "units": units[last_month],
                **_compare(current, units[last_month]),
            }
    last_three = dict(list(units.items())[-3:])
    if len(last_three) == 3:
        first, middle, last = last_three.values()
        if first < middle < last:
            direction = "rising"
        elif first > middle > last:
            direction = "falling"
        else:
            direction = "mixed"
        facts["last_3_months"] = {
            "units": last_three,
            "direction": direction,
            **_compare(last, first),
        }
        estimate: Facts = {
            "average_of_last_3_months": _round(mean(last_three.values()))
        }
        if month and (same := _shift(month, -11)) in units:
            estimate["same_month_last_year"] = {"month": same, "units": units[same]}
        facts["next_month_estimate"] = estimate
    summer, winter = _season(units, SUMMER), _season(units, WINTER)
    facts["summer_june_to_august"] = summer
    facts["winter_december_to_february"] = winter
    if summer and winter:
        facts["summer_minus_winter"] = {
            "total_units": _round(
                float(str(summer["total"])) - float(str(winter["total"]))
            ),
            "average_units_per_month": _round(
                float(str(summer["average"])) - float(str(winter["average"]))
            ),
        }
    return facts


def _money(bill: Level1, history: list[MonthUsage]) -> Facts:
    facts: Facts = {}
    current = bill.current_bill
    units = bill.units_consumed
    if current is not None and bill.total_taxes is not None:
        facts["current_bill_before_taxes"] = _round(current - bill.total_taxes)
        if current:
            facts["taxes_percent_of_current_bill"] = _round(
                bill.total_taxes / current * 100
            )
    if current is not None and units:
        rate = current / units
        facts["cost_per_unit_including_taxes"] = _round(rate)
        earlier = [row for row in history if row.month != bill.bill_month]
        last = earlier[-1] if earlier else None
        if last is not None and last.units is not None:
            facts["estimate_at_previous_month_units"] = {
                "month": last.month,
                "units": last.units,
                "estimated_amount": _round(rate * last.units),
                "method": "current bill per unit times that month's units",
            }
    late, within = bill.payable_after_due_date, bill.payable_within_due_date
    if late is not None and within is not None:
        facts["extra_if_paid_late"] = _round(late - within)
    amounts = {
        row.month: row.billed_amount for row in history if row.billed_amount is not None
    }
    if bill.bill_month and current is not None:
        amounts[bill.bill_month] = current
    if len(amounts) > 1:
        recent = [amounts[month] for month in sorted(amounts)][-12:]
        facts["monthly_set_aside"] = {
            "months_counted": len(recent),
            "total": _round(sum(recent)),
            "average_per_month": _round(mean(recent)),
        }
    return facts


def _payments(bill: Level1, history: list[MonthUsage]) -> Facts:
    rows = [
        row
        for row in history
        if row.month != bill.bill_month
        and (row.billed_amount is not None or row.payment is not None)
    ][-12:]
    if all(row.payment is None for row in rows):
        return {}
    return {
        "payment_history": {
            "months_shown": len(rows),
            "months_with_a_payment": [row.month for row in rows if row.payment],
            "months_without_a_payment": [row.month for row in rows if not row.payment],
            "months_paid_less_than_billed": [
                row.month
                for row in rows
                if row.payment
                and row.billed_amount
                and row.payment < row.billed_amount - 1
            ],
        }
    }


def compute_facts(record: BillRecord) -> Facts:
    """Return every figure that can be derived from the extracted values."""
    bill, history = record.level1, record.supplement.history
    facts = {
        **_usage(bill, history),
        **_money(bill, history),
        **_payments(bill, history),
    }
    return {key: value for key, value in facts.items() if value is not None}
