"""Generate and download the two CSV files."""

from fastapi import APIRouter
from fastapi.responses import FileResponse

from app.api.deps import JobsDep, ServicesDep
from app.errors import NotFoundError
from app.services.batch import Level
from app.services.jobs import BatchJob

router = APIRouter(prefix="/batch")


@router.post("/{level}", status_code=202)
def handle_start(level: Level, jobs: JobsDep) -> BatchJob:
    """Clear the previous results of a level and regenerate them."""
    return jobs.start_batch(level)


@router.get("/jobs/{job_id}")
def handle_job(job_id: str, jobs: JobsDep) -> BatchJob:
    """Progress and per-bill errors."""
    return jobs.get(job_id)


@router.get("/{level}/download")
def handle_download(level: Level, services: ServicesDep) -> FileResponse:
    """The generated CSV."""
    path = services.batch.output_path(level)
    if not path.is_file():
        raise NotFoundError("This file has not been generated yet.")
    return FileResponse(path, media_type="text/csv", filename=path.name)
