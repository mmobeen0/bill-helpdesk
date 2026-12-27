"""A single background worker, so that all OCR runs on one thread."""

import logging
import threading
import uuid
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field

from app.errors import AppError, ConflictError, NotFoundError
from app.services.batch import BatchRunner, Level

logger = logging.getLogger(__name__)


class BatchJob(BaseModel):
    """Progress of one CSV run."""

    id: str
    level: Level
    state: Literal["queued", "running", "done", "failed"] = "queued"
    done: int = 0
    total: int = 0
    failed: dict[str, str] = Field(default_factory=dict)
    error: str | None = None


class Jobs:
    """Queue processing work and track batch runs."""

    def __init__(self, batch: BatchRunner) -> None:
        self.batch = batch
        self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="worker")
        self._jobs: dict[str, BatchJob] = {}
        self._lock = threading.Lock()

    def submit(self, task: Callable[[], object]) -> None:
        """Run a task later; failures are logged."""

        def run() -> None:
            try:
                task()
            except AppError as error:
                logger.warning("Background task failed: %s", error.message)
            except Exception:
                logger.exception("Background task failed")

        self._executor.submit(run)

    def run[T](self, task: Callable[[], T]) -> T:
        """Run a task on the worker thread and wait for its result."""
        return self._executor.submit(task).result()

    def start_batch(self, level: Level, bills_dir: Path | None = None) -> BatchJob:
        """Queue a CSV run unless one is already pending."""
        with self._lock:
            if any(job.state in {"queued", "running"} for job in self._jobs.values()):
                raise ConflictError("A CSV run is already in progress.")
            job = BatchJob(id=uuid.uuid4().hex, level=level)
            self._jobs[job.id] = job
        self.submit(lambda: self._run(job, bills_dir))
        return job.model_copy()

    def _run(self, job: BatchJob, bills_dir: Path | None) -> None:
        def progress(done: int, total: int) -> None:
            job.done, job.total = done, total

        job.state = "running"
        try:
            result = self.batch.run(job.level, bills_dir, progress)
        except Exception as error:
            job.state, job.error = "failed", str(error)
            raise
        job.failed = result.failed
        job.state = "failed" if result.failed else "done"

    def get(self, job_id: str) -> BatchJob:
        """The current state of a job."""
        if job_id not in self._jobs:
            raise NotFoundError("No such job.")
        return self._jobs[job_id].model_copy()

    def shutdown(self) -> None:
        """Drop queued work and stop the worker."""
        self._executor.shutdown(wait=False, cancel_futures=True)
