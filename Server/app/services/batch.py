"""Generate `level1.csv` and `level2.csv` from the templates."""

import csv
import logging
import threading
from collections.abc import Callable
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field

from app.config import Settings
from app.errors import AppError, ConflictError, NotFoundError
from app.services.pipeline import Pipeline

logger = logging.getLogger(__name__)
Level = Literal["level1", "level2"]
FILLED_COLUMN: dict[Level, str] = {"level1": "json", "level2": "answer"}
BILL_SUFFIXES = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff", ".pdf"}
Rows = list[dict[str, str]]
Progress = Callable[[int, int], None]


class BatchResult(BaseModel):
    """Outcome of one CSV run."""

    output: str
    failed: dict[str, str] = Field(default_factory=dict)


def _read(path: Path) -> Rows:
    if not path.is_file():
        raise NotFoundError(f"CSV template not found: {path}")
    with path.open(encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


def write_csv(path: Path, rows: Rows) -> None:
    """Replace the file atomically, keeping column and row order."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    with temporary.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    temporary.replace(path)


def find_bills(folder: Path) -> dict[str, Path]:
    """Map bill ids (file names without extension) to files."""
    if not folder.is_dir():
        raise NotFoundError(f"Bills folder not found: {folder}")
    bills = {
        path.stem: path
        for path in sorted(folder.iterdir())
        if path.suffix.lower() in BILL_SUFFIXES
    }
    if not bills:
        raise NotFoundError(f"No bills found in {folder}")
    return bills


def build_rows(template: Rows, level: Level, bill_ids: list[str]) -> Rows:
    """Template rows with an empty result column, matched to the bills."""
    column = FILLED_COLUMN[level]
    if {row["bill_id"] for row in template} <= set(bill_ids):
        return [{**row, column: ""} for row in template]
    if level == "level1":
        return [{"bill_id": bill_id, column: ""} for bill_id in bill_ids]
    first = template[0]["bill_id"]
    questions = [row for row in template if row["bill_id"] == first]
    return [
        {**row, "bill_id": bill_id, column: ""}
        for bill_id in bill_ids
        for row in questions
    ]


class BatchRunner:
    """Runs one CSV generation at a time."""

    def __init__(self, settings: Settings, pipeline: Pipeline) -> None:
        self.settings = settings
        self.pipeline = pipeline
        self._lock = threading.Lock()

    def output_path(self, level: Level) -> Path:
        """Where the CSV of a level is written."""
        return self.settings.output_dir / f"{level}.csv"

    def run(
        self,
        level: Level,
        bills_dir: Path | None = None,
        on_progress: Progress = lambda done, total: None,
    ) -> BatchResult:
        """Clear the previous results and regenerate them bill by bill."""
        if not self._lock.acquire(blocking=False):
            raise ConflictError("A CSV run is already in progress.")
        try:
            return self._run(level, bills_dir or self.settings.bills_dir, on_progress)
        finally:
            self._lock.release()

    def _run(self, level: Level, bills_dir: Path, on_progress: Progress) -> BatchResult:
        bills = find_bills(bills_dir)
        template = _read(self.settings.templates_dir / f"{level}.csv")
        rows = build_rows(template, level, list(bills))
        output = self.output_path(level)
        write_csv(output, rows)
        result = BatchResult(output=str(output))
        bill_ids = list(dict.fromkeys(row["bill_id"] for row in rows))
        for done, bill_id in enumerate(bill_ids, start=1):
            selected = [row for row in rows if row["bill_id"] == bill_id]
            try:
                self._fill(level, bills[bill_id], selected)
            except AppError as error:
                result.failed[bill_id] = error.message
            except Exception as error:
                logger.exception("Bill %s failed", bill_id)
                result.failed[bill_id] = f"Unexpected error: {error}"
            write_csv(output, rows)
            on_progress(done, len(bill_ids))
        return result

    def _fill(self, level: Level, bill: Path, rows: Rows) -> None:
        data = bill.read_bytes()
        case = None if level == "level1" else self.pipeline.find(data)
        if case is None or case.record is None:
            queued = self.pipeline.register(data, bill.name)
            case = self.pipeline.process(queued.id)
        assert case.record is not None
        if level == "level1":
            rows[0]["json"] = case.record.level1.model_dump_json()
            return
        questions = {row["question_id"]: row["question"] for row in rows}
        answers = self.pipeline.answer(case.id, questions)
        for row in rows:
            row["answer"] = answers[row["question_id"]]
