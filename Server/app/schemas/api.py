"""Request and response bodies."""

from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, StringConstraints

from app.schemas.bill import Number, Provider
from app.services.checks import CaseStatus
from app.services.grounding import GroundingSpan
from app.storage.cases import Case, ErrorInfo, ProcessingState

Question = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)
]
AnswerText = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)
]


class Health(BaseModel):
    """Service readiness."""

    status: str = "ok"
    ocr_loaded: bool
    api_key_present: bool
    model: str
    requests_left_today: int


class CaseSummary(BaseModel):
    """A row of the case list."""

    id: str
    filename: str
    created_at: datetime
    state: ProcessingState
    error: ErrorInfo | None
    provider: Provider | None = None
    bill_month: str | None = None
    payable_within_due_date: Number | None = None
    due_date: str | None = None
    status: CaseStatus | None = None

    @classmethod
    def from_case(cls, case: Case) -> "CaseSummary":
        """Summarise a stored case."""
        bill = case.record.level1 if case.record else None
        return cls(
            id=case.id,
            filename=case.filename,
            created_at=case.created_at,
            state=case.state,
            error=case.error,
            provider=bill.provider if bill else None,
            bill_month=bill.bill_month if bill else None,
            payable_within_due_date=bill.payable_within_due_date if bill else None,
            due_date=bill.due_date if bill else None,
            status=case.status,
        )


class UploadError(BaseModel):
    """A rejected file in a multi-file upload."""

    filename: str
    code: str
    message: str


class UploadResult(BaseModel):
    """Accepted and rejected files."""

    documents: list[CaseSummary]
    errors: list[UploadError]


class AskRequest(BaseModel):
    """A question about one bill."""

    question: Question


class AskResponse(BaseModel):
    """An answer with whatever grounding is available."""

    answer: str
    grounding: list[GroundingSpan]
    document_text: str


class DraftRequest(BaseModel):
    """The exchange to turn into a reply."""

    question: Question
    answer: AnswerText


class DraftResponse(BaseModel):
    """An editable message for the customer."""

    message: str
