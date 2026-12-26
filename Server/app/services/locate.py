"""Find where each extracted value is printed on the bill.

Values are matched against OCR lines by parsing them the same way extraction does.
A value printed more than once is settled by the label beside or above it. This only
drives highlighting and never changes an extracted value.
"""

import re
from collections.abc import Callable, Iterator
from dataclasses import dataclass

from app.schemas.bill import BillRecord, Number
from app.schemas.ocr import BBox, FieldLocation, OcrLine
from app.services.normalize import parse_date, parse_month, parse_number

DATE = re.compile(
    r"\d{1,2}(?:st|nd|rd|th)?[\s\-/.]*[A-Za-z]{3,9}[\s\-/.,']*\d{2,4}"
    r"|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}"
)
MONTH = re.compile(r"(?<![A-Za-z])[A-Za-z]{3,9}[\s\-/.']*\d{2,4}")
NUMBER = re.compile(
    r"(?<![\d,A-Za-z-])(?<!\d\.)-?\d[\d,]*(?:\.\d+)?(?:\s?CR\b)?(?![\d,]|\.\d|-\d)"
)
DATE_KEYS = {"reading_date", "issue_date", "due_date"}

LABELS = {
    "tariff": r"tariff",
    "sanctioned_load_kw": r"san\.? ?load|sanc|s\. ?load|sanctioned",
    "bill_month": r"bill(ing)? month",
    "reading_date": r"reading date",
    "issue_date": r"issue date",
    "due_date": r"due date",
    "previous_reading": r"previous",
    "current_reading": r"present|current reading",
    "units_consumed": r"units",
    "multiplying_factor": r"^mf|multiply",
    "total_charges": r"net electricity|^electricity charges|lesco charges|^total$",
    "total_taxes": r"taxes and duties|^taxes|govt|^total$",
    "current_bill": r"current bill|charges for current month",
    "arrears": r"arrear|previous dues",
    "payable_within_due_date": r"payable within|amount due|grand total",
    "payable_after_due_date": r"payable after|after \d|surcharge",
    "energy": r"total electricity|cost of electricity|energy|variable|units? upto",
    "fixed": r"fixed",
    "fpa": r"fpa|fca|fuel",
    "quarterly_adjustment": r"quarterly|qta",
    "surcharge": r"(?<!l\.p\.)(?<!payment )surcharge|phl",
    "meter_rent": r"meter rent|service rent",
    "subsidy": r"subsid|relief",
    "gst": r"gst|sales tax",
    "electricity_duty": r"electricity duty|^ed\b",
    "income_tax": r"income tax",
    "municipal_tax": r"muct|kmc|municipal",
    "other_tax": r"tax|tv fee",
    "other": r"charge|adjustment",
    "late": r"surcharge|payable|after|till",
}


@dataclass(frozen=True)
class Token:
    """A value-sized piece of a line."""

    line: OcrLine
    start: int
    end: int

    @property
    def text(self) -> str:
        return self.line.text[self.start : self.end]

    @property
    def bbox(self) -> BBox:
        """Share of the line box, assuming evenly spaced characters."""
        left, top, right, bottom = self.line.bbox
        width = (right - left) / max(len(self.line.text), 1)
        return (left + width * self.start, top, left + width * self.end, bottom)


Matcher = Callable[[OcrLine], Iterator[Token]]


def _amount(value: Number) -> Matcher:
    """Match on magnitude: credits and subsidies may be printed without a sign."""

    def match(line: OcrLine) -> Iterator[Token]:
        # Blank out dates so that their day and year are not read as amounts.
        text = DATE.sub(lambda found: "#" * len(found[0]), line.text)
        for found in NUMBER.finditer(text):
            parsed = parse_number(found[0])
            if parsed is not None and abs(abs(parsed) - abs(value)) < 0.005:
                yield Token(line, found.start(), found.end())

    return match


def _max_unlabelled(value: object) -> int:
    """How many label-less matches to trust: small numbers turn up all over a bill."""
    if not isinstance(value, int | float):
        return 3
    if abs(value) < 10:
        return 0
    return 1 if abs(value) < 100 else 3


def _time(value: str, pattern: re.Pattern, parse: Callable) -> Matcher:
    def match(line: OcrLine) -> Iterator[Token]:
        for found in pattern.finditer(line.text):
            if parse(found[0]) == value:
                yield Token(line, found.start(), found.end())

    return match


def _words(value: str) -> Matcher:
    pattern = re.compile(r"\s*".join(map(re.escape, value.split())), re.IGNORECASE)

    def match(line: OcrLine) -> Iterator[Token]:
        for found in pattern.finditer(line.text):
            yield Token(line, found.start(), found.end())

    return match


def _distance(token: Token, label: OcrLine, pattern: re.Pattern) -> float | None:
    """How far a label is from a value: in the same line, to its left or above."""
    if label is token.line:
        return 0 if pattern.search(label.text[: token.start].strip()) else None
    if label.page != token.line.page or not pattern.search(label.text.strip()):
        return None
    left, top, right, bottom = token.bbox
    label_left, label_top, label_right, label_bottom = label.bbox
    height = max(bottom - top, label_bottom - label_top)
    offset = abs((top + bottom) - (label_top + label_bottom)) / 2
    if offset < height * 0.7 and label_left < left:
        return max(left - label_right, 0)
    center = (left + right) / 2
    above = top - label_top
    if 0 < above <= height * 4 and label_left - 40 <= center <= label_right + 40:
        return 100 + above * 4
    return None


def _find(
    lines: list[OcrLine],
    matcher: Matcher,
    label: str,
    used: set[Token],
    max_unlabelled: int = 3,
) -> list[Token]:
    """The labelled occurrence if there is one, otherwise every occurrence."""
    tokens = [token for line in lines for token in matcher(line) if token not in used]
    pattern = re.compile(LABELS[label], re.IGNORECASE)
    scored = []
    for index, token in enumerate(tokens):
        distances = [_distance(token, line, pattern) for line in lines]
        if near := [distance for distance in distances if distance is not None]:
            scored.append((min(near), index))
    if scored:
        return [tokens[min(scored)[1]]]
    if len(tokens) > max_unlabelled:
        return []
    return tokens


def locate_fields(
    record: BillRecord, lines: list[OcrLine]
) -> dict[str, list[FieldLocation]]:
    """Map keys such as `current_bill` or `charges.0` to boxes on the bill."""
    bill, supplement = record.level1, record.supplement
    found: dict[str, list[Token]] = {}
    used: set[Token] = set()

    for key, value in bill.model_dump(exclude={"charges", "taxes"}).items():
        if value is None or key == "provider":
            continue
        if key in DATE_KEYS:
            matcher = _time(value, DATE, parse_date)
        elif key == "bill_month":
            matcher = _time(value, MONTH, parse_month)
        elif key == "tariff":
            matcher = _words(value)
        else:
            matcher = _amount(value)
        found[key] = _find(
            lines, matcher, key, set(), max_unlabelled=_max_unlabelled(value)
        )

    if supplement.multiplying_factor is not None:
        matcher = _amount(supplement.multiplying_factor)
        found["multiplying_factor"] = _find(
            lines, matcher, "multiplying_factor", set(), max_unlabelled=0
        )

    for group, items in (("charges", bill.charges), ("taxes", bill.taxes)):
        for index, item in enumerate(items):
            tokens = _find(
                lines,
                _amount(item.amount),
                item.type,
                used,
                max_unlabelled=_max_unlabelled(item.amount),
            )
            if len(tokens) == 1:
                used.add(tokens[0])
            found[f"{group}.{index}"] = tokens

    for index, tier in enumerate(supplement.late_surcharges):
        found[f"late.{index}"] = [
            token
            for printed in (tier.surcharge, tier.payable)
            if (amount := parse_number(printed))
            for token in _find(lines, _amount(amount), "late", set())
        ]

    return {
        key: [FieldLocation(page=t.line.page, bbox=t.bbox) for t in tokens]
        for key, tokens in found.items()
        if tokens
    }
