from pathlib import Path

import pytest
from langextract import data

from app.errors import RateLimitError
from app.schemas.ocr import PageSize
from app.services.grounding import to_spans
from app.services.ocr import PageResult, RawBlock, block_text, build_document
from app.services.rate_limit import RateLimiter


def test_rate_limiter_spaces_requests_and_stops_at_quota(tmp_path: Path) -> None:
    waits: list[float] = []
    limiter = RateLimiter(
        15, 2, tmp_path / "quota.json", clock=lambda: 100.0, sleep=waits.append
    )
    limiter.acquire()
    limiter.acquire()
    assert waits == [pytest.approx(4.3)]
    assert limiter.remaining_today() == 0
    with pytest.raises(RateLimitError):
        limiter.acquire()


def test_tables_are_flattened() -> None:
    html = "<table><tr><td>MF</td><td>UNITS</td></tr><tr><td>1</td><td>158</td></tr>"
    assert block_text(html) == "MF | UNITS\n1 | 158"


def test_spans_index_the_document_text() -> None:
    size = PageSize(width=1, height=1)
    blocks = [
        RawBlock(label="text", content="Due 21-Apr", bbox=(1, 2, 3, 4)),
        RawBlock(label="image", content="", bbox=None),
        RawBlock(label="text", content="151 units", bbox=(5, 6, 7, 8)),
    ]
    document = build_document([PageResult(size=size, blocks=blocks)])
    start = document.text.index("151")
    found = data.Extraction(
        extraction_class="evidence",
        extraction_text="151",
        char_interval=data.CharInterval(start_pos=start, end_pos=start + 3),
        alignment_status=data.AlignmentStatus.MATCH_EXACT,
    )
    missing = data.Extraction(extraction_class="evidence", extraction_text="999")
    spans = to_spans([found, missing], document)
    assert [(span.text, span.bbox, span.match) for span in spans] == [
        ("151", (5, 6, 7, 8), "exact")
    ]
    assert document.text[spans[0].start : spans[0].end] == "151"
