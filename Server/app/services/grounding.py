"""Locate the bill text behind an answer with LangExtract."""

import re
from typing import Any, Literal

import langextract as lx
from langextract import exceptions
from pydantic import BaseModel

from app.prompts.ground import EXAMPLES, INSTRUCTIONS
from app.schemas.ocr import BBox, OcrDocument
from app.services.llm import TRANSPORT_ERRORS, GeminiGateway

CHUNK_CHARS = 100_000


class GroundingSpan(BaseModel):
    """`start` and `end` index the document text; `end` is exclusive."""

    text: str
    start: int
    end: int
    page: int | None
    bbox: BBox | None
    match: Literal["exact", "approximate"]


def _digits(text: str) -> str:
    return re.sub(r"\D", "", text)


def _locate(extraction: Any, text: str) -> tuple[int, int, bool] | None:
    """Prefer a verbatim match; otherwise accept an alignment with the same digits."""
    wanted = extraction.extraction_text
    interval, status = extraction.char_interval, extraction.alignment_status
    start = interval.start_pos if interval else None
    end = interval.end_pos if interval else None
    aligned = start is not None and end is not None and 0 <= start < end <= len(text)
    if aligned and status is not None and status.value == "match_exact":
        return start, end, True
    if len(wanted) > 1 and (found := text.find(wanted)) >= 0:
        return found, found + len(wanted), True
    if aligned and _digits(wanted) in _digits(text[start:end]):
        return start, end, False
    return None


def to_spans(extractions: list[Any], document: OcrDocument) -> list[GroundingSpan]:
    """Keep located extractions and attach the block each one falls in."""
    spans: dict[tuple[int, int], GroundingSpan] = {}
    for extraction in extractions:
        located = _locate(extraction, document.text)
        if located is None:
            continue
        start, end, exact = located
        text = document.text[start:end]
        block = next(
            (item for item in document.blocks if item.start <= start < item.end), None
        )
        spans[start, end] = GroundingSpan(
            text=text,
            start=start,
            end=end,
            page=block.page if block else None,
            bbox=block.bbox if block else None,
            match="exact" if exact else "approximate",
        )
    return [spans[key] for key in sorted(spans)]


class Grounder:
    """One LangExtract request per question."""

    def __init__(self, llm: GeminiGateway) -> None:
        self.llm = llm

    def _extract(self, text: str, prompt: str, model: str) -> list[Any]:
        try:
            result: Any = lx.extract(
                text_or_documents=text,
                prompt_description=prompt,
                examples=EXAMPLES,
                model_id=model,
                api_key=self.llm.api_key,
                max_char_buffer=CHUNK_CHARS,
                max_workers=1,
                batch_length=1,
                extraction_passes=1,
                show_progress=False,
                language_model_params={
                    "http_options": self.llm.http_options,
                    "max_retries": 0,
                },
            )
        except exceptions.InferenceRuntimeError as error:
            original = error.original
            if isinstance(original, Exception) and isinstance(
                original, (*TRANSPORT_ERRORS, *self.llm.api_errors)
            ):
                raise original from error
            raise
        return result.extractions or []

    def ground(
        self, document: OcrDocument, question: str, answer: str
    ) -> list[GroundingSpan]:
        """Return the spans supporting the answer; may be empty."""
        prompt = INSTRUCTIONS.format(question=question, answer=answer)
        model = self.llm.model
        found = self.llm.call(lambda: self._extract(document.text, prompt, model))
        return to_spans(found, document)
