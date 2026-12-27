import csv
import io
from pathlib import Path
from typing import Any

import pytest
from PIL import Image
from pydantic import BaseModel

from app.config import Settings
from app.container import Services, build_services
from app.errors import ModelError
from app.schemas.bill import RawBill
from app.schemas.ocr import OcrDocument, PageSize
from app.services.answering import Answer, Answers, Draft
from app.services.grounding import Grounder, GroundingSpan
from app.services.llm import GeminiGateway
from app.services.ocr import PageResult, RawBlock, RawLine

RAW_BILL: dict[str, Any] = {
    "is_electricity_bill": True,
    "provider": "K-Electric",
    "tariff": "A1-R",
    "sanctioned_load_kw": "3",
    "bill_month": "Apr-26",
    "reading_date": "03-Apr-26",
    "issue_date": "07-Apr-2026",
    "due_date": "21st Apr 2026",
    "previous_reading": "1,000",
    "current_reading": "1,151",
    "units_consumed": "151",
    "charges": [
        {"type": "energy", "amount": "2,860.62"},
        {"type": "other", "amount": "0"},
    ],
    "total_charges": "2,860.62",
    "taxes": [{"type": "gst", "amount": "569.62"}],
    "total_taxes": "569.62",
    "current_bill": "Rs. 3,430.24",
    "arrears": "0.53CR",
    "payable_within_due_date": "Rs. 3,430",
    "payable_after_due_date": "3,716",
    "multiplying_factor": "1",
    "history": [
        {
            "month": "Mar-26",
            "units": "115",
            "billed_amount": "2,577.31",
            "payment": "2577",
        }
    ],
    "late_surcharges": [],
    "fuel_adjustment_month": "Feb-26",
    "is_net_metered": False,
    "net_metering_evidence": None,
}


class FakeEngine:
    def __init__(self) -> None:
        self.reads = 0

    def read_page(self, source: Path, processed: Path) -> PageResult:
        self.reads += 1
        Image.open(source).save(processed)
        return PageResult(
            size=PageSize(width=10, height=10),
            blocks=[RawBlock(label="text", content="151 units", bbox=(0, 0, 5, 5))],
        )

    def read_lines(self, image: Path) -> list[RawLine]:
        return [RawLine(text="Units (KWh) 151", bbox=(0, 0, 150, 10))]


class FakeGemini(GeminiGateway):
    fail = False

    @property
    def model(self) -> str:
        return "fake-model"

    def generate[M: BaseModel](
        self,
        schema: type[M],
        instructions: str,
        text: str,
        images: list[Path] | None = None,
    ) -> M:
        if self.fail:
            raise ModelError("boom")
        if schema is RawBill:
            return schema.model_validate(RAW_BILL)
        if schema is Draft:
            return schema.model_validate({"message": "Dear customer"})
        start = text.index("<questions>") + len("<questions>")
        import json

        questions = json.loads(text[start : text.index("</questions>")])
        answers = [Answer(question_id=key, answer=f"Re {key}") for key in questions]
        return schema.model_validate(Answers(answers=answers).model_dump())


class BrokenGrounder(Grounder):
    def ground(
        self, document: OcrDocument, question: str, answer: str
    ) -> list[GroundingSpan]:
        raise RuntimeError("no grounding")


def png_bytes(color: str = "white") -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (10, 10), color).save(buffer, "PNG")
    return buffer.getvalue()


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    bills, templates = tmp_path / "bills", tmp_path / "templates"
    bills.mkdir()
    templates.mkdir()
    (bills / "KESC_1.png").write_bytes(png_bytes("white"))
    (bills / "KESC_2.png").write_bytes(png_bytes("black"))
    for name, header, rows in (
        ("level1", ["bill_id", "json"], [["KESC_2", ""], ["KESC_1", ""]]),
        (
            "level2",
            ["bill_id", "question_id", "question", "answer"],
            [["KESC_2", "Q1", "Why, so high?", ""], ["KESC_1", "Q1", "Why?", ""]],
        ),
    ):
        with (templates / f"{name}.csv").open("w", newline="") as handle:
            csv.writer(handle).writerows([header, *rows])
    return Settings(
        _env_file=None,
        gemini_api_key="test",
        data_dir=tmp_path / "data",
        output_dir=tmp_path / "output",
        templates_dir=templates,
        bills_dir=bills,
    )


@pytest.fixture
def services(settings: Settings) -> Services:
    llm = FakeGemini(settings)
    return build_services(settings, FakeEngine(), llm, BrokenGrounder(llm))
