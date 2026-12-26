"""The one orchestration used by both the API and the CSV runner."""

import hashlib
import logging
from functools import partial
from pathlib import Path

from app.config import Settings
from app.errors import (
    AppError,
    ConflictError,
    NotFoundError,
    UnreadableBillError,
)
from app.schemas.bill import BillRecord, RawBill
from app.schemas.ocr import FieldLocation
from app.services.answering import answer_questions, draft_reply
from app.services.checks import case_status, run_checks
from app.services.grounding import Grounder, GroundingSpan
from app.services.ingest import save_pages
from app.services.llm import GeminiGateway
from app.services.locate import locate_fields
from app.services.normalize import to_record
from app.services.ocr import OcrService
from app.storage.cases import (
    Case,
    CaseStore,
    ErrorInfo,
    ProcessingStage,
    Progress,
)

logger = logging.getLogger(__name__)
EXTRACT_PROMPT = Path(__file__).resolve().parent.parent / "prompts" / "extract.md"


class Pipeline:
    """Ingest, read, extract, check, answer and ground."""

    def __init__(
        self,
        settings: Settings,
        store: CaseStore,
        ocr: OcrService,
        llm: GeminiGateway,
        grounder: Grounder,
    ) -> None:
        self.settings = settings
        self.store = store
        self.ocr = ocr
        self.llm = llm
        self.grounder = grounder

    @staticmethod
    def case_id(data: bytes) -> str:
        """Identical files share one case."""
        return hashlib.sha256(data).hexdigest()[:16]

    def find(self, data: bytes) -> Case | None:
        """The stored case for this file, if any."""
        try:
            return self.store.get(self.case_id(data))
        except NotFoundError:
            return None

    def register(self, data: bytes, filename: str) -> Case:
        """Validate an upload, save its pages and create a queued case."""
        case_id = self.case_id(data)
        save_pages(data, self.store.folder(case_id), self.settings)
        case = Case(id=case_id, filename=Path(filename).name)
        self.store.save(case)
        return case

    def process(self, case_id: str, use_cache: bool = True) -> Case:
        """Run OCR, extraction and checks; failures are recorded and re-raised."""
        case = self.store.get(case_id)
        case.state, case.error, case.progress = "processing", None, None
        self.store.save(case)
        try:
            record = self._extract(case, use_cache)
        except Exception as error:
            code = error.code if isinstance(error, AppError) else "internal_error"
            message = (
                str(error) if isinstance(error, AppError) else "Processing failed."
            )
            case.state, case.error = "failed", ErrorInfo(code=code, message=message)
            self.store.save(case)
            raise
        self._advance(case, "checking")
        case.record = record
        case.checks = run_checks(record)
        case.status = case_status(record, case.checks)
        case.state, case.progress = "done", None
        self.store.save(case)
        return case

    def _advance(
        self, case: Case, stage: ProcessingStage, page: int = 1, pages: int = 1
    ) -> None:
        case.progress = Progress(stage=stage, page=page, pages=pages)
        self.store.save(case)

    def _extract(self, case: Case, use_cache: bool) -> BillRecord:
        folder = self.store.folder(case.id)
        document = self.ocr.read(
            folder, use_cache, partial(self._advance, case, "reading")
        )
        if not document.text.strip():
            raise UnreadableBillError("No text could be read from the file.")
        self._advance(case, "extracting")
        raw = self.llm.generate(
            RawBill,
            EXTRACT_PROMPT.read_text(encoding="utf-8"),
            f"<bill_text>\n{document.text}\n</bill_text>",
            self._images(case.id, len(document.pages)),
        )
        if not raw.is_electricity_bill:
            raise UnreadableBillError("This does not look like an electricity bill.")
        return to_record(raw)

    def _images(self, case_id: str, pages: int) -> list[Path]:
        return [self.store.page_image(case_id, page) for page in range(1, pages + 1)]

    def answer(self, case_id: str, questions: dict[str, str]) -> dict[str, str]:
        """Answer questions about a processed case."""
        case = self.store.get(case_id)
        if case.record is None:
            raise ConflictError("This document has not been processed successfully.")
        document = self.store.ocr(case_id)
        return answer_questions(
            self.llm,
            case.record,
            document.text,
            self._images(case_id, len(document.pages)),
            questions,
        )

    def ask(self, case_id: str, question: str) -> tuple[str, list[GroundingSpan]]:
        """Answer one question and attach whatever grounding is available."""
        answer = self.answer(case_id, {"Q": question})["Q"]
        try:
            spans = self.grounder.ground(self.store.ocr(case_id), question, answer)
        except Exception:
            logger.warning("Grounding failed", exc_info=True)
            spans = []
        return answer, spans

    def locations(self, case_id: str) -> dict[str, list[FieldLocation]]:
        """Where each extracted value is printed; runs OCR, so use the worker."""
        case = self.store.get(case_id)
        if case.record is None:
            return {}
        lines = self.ocr.lines(self.store.folder(case_id))
        return locate_fields(case.record, lines)

    def draft(self, question: str, answer: str) -> str:
        """Draft a customer reply from an answer."""
        return draft_reply(self.llm, question, answer)
