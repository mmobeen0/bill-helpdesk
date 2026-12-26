"""LangExtract instructions and examples for locating evidence."""

from langextract import data

INSTRUCTIONS = """\
Find the text on an electricity bill that supports an answer to a question.
Extract the printed values the answer relies on, copied exactly from the bill text,
character for character, in order of appearance. For an inferred or calculated
answer, extract the printed input values. Include every value mentioned in the
answer that is printed on the bill. Never extract text that is not on the bill.

Question: {question}
Answer: {answer}
"""

_EXAMPLE_TEXT = """\
Bill Month: Apr-26

151 units

Variable Upto 100 Units | 100.00 | 10.5400 | 1,054.00

Till 21-Apr-2026 | Rs.3,430"""


def _evidence(text: str) -> data.Extraction:
    return data.Extraction(extraction_class="evidence", extraction_text=text)


EXAMPLES = [
    data.ExampleData(
        text=_EXAMPLE_TEXT,
        extractions=[_evidence("151 units"), _evidence("Rs.3,430")],
    )
]
