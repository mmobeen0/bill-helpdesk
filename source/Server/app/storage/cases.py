"""One folder per case: `case.json`, the OCR result and page images."""

import re
import shutil
import threading
from datetime import UTC, datetime
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field

from app.errors import NotFoundError
from app.schemas.bill import BillRecord
from app.schemas.ocr import OcrDocument
from app.services.checks import CaseStatus, CheckResult

ProcessingState = Literal["queued", "processing", "done", "failed"]
ProcessingStage = Literal["reading", "extracting", "checking"]
CASE_ID = re.compile(r"[0-9a-f]{16}")


class ErrorInfo(BaseModel):
    """A stored or returned error."""

    code: str
    message: str


class Progress(BaseModel):
    """The step a case is on, or the one it failed at."""

    stage: ProcessingStage
    page: int = 1
    pages: int = 1
    since: datetime = Field(default_factory=lambda: datetime.now(UTC))


class Case(BaseModel):
    """A bill and everything derived from it."""

    id: str
    filename: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
    state: ProcessingState = "queued"
    error: ErrorInfo | None = None
    record: BillRecord | None = None
    checks: list[CheckResult] = Field(default_factory=list)
    status: CaseStatus | None = None
    progress: Progress | None = None


class CaseStore:
    """File-based case storage."""

    def __init__(self, root: Path) -> None:
        self.root = root
        self._lock = threading.RLock()

    def folder(self, case_id: str) -> Path:
        """The directory of a case; the id is validated to stay inside the root."""
        if not CASE_ID.fullmatch(case_id):
            raise NotFoundError("No such document.")
        return self.root / case_id

    def save(self, case: Case) -> None:
        """Write the case atomically."""
        with self._lock:
            folder = self.folder(case.id)
            folder.mkdir(parents=True, exist_ok=True)
            temporary = folder / "case.json.tmp"
            temporary.write_text(case.model_dump_json(), encoding="utf-8")
            temporary.replace(folder / "case.json")

    def get(self, case_id: str) -> Case:
        """Load a case or raise `NotFoundError`."""
        with self._lock:
            path = self.folder(case_id) / "case.json"
            if not path.is_file():
                raise NotFoundError("No such document.")
            return Case.model_validate_json(path.read_text(encoding="utf-8"))

    def list(self) -> list[Case]:
        """All cases, newest first."""
        with self._lock:
            paths = self.root.glob("*/case.json")
            cases = [self.get(path.parent.name) for path in paths]
        return sorted(cases, key=lambda case: case.created_at, reverse=True)

    def delete(self, case_id: str) -> None:
        """Remove a case and its files."""
        self.get(case_id)
        with self._lock:
            shutil.rmtree(self.folder(case_id))

    def ocr(self, case_id: str) -> OcrDocument:
        """The stored OCR result of a processed case."""
        path = self.folder(case_id) / "ocr.json"
        if not path.is_file():
            raise NotFoundError("This document has not been read yet.")
        return OcrDocument.model_validate_json(path.read_text(encoding="utf-8"))

    def page_image(self, case_id: str, page: int) -> Path:
        """The processed image of one page, numbered from 1."""
        path = self.folder(case_id) / f"page-{page}.png"
        if not path.is_file():
            raise NotFoundError("No such page.")
        return path
