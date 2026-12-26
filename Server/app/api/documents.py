"""Upload bills, review cases and ask questions."""

from functools import partial

from fastapi import APIRouter, UploadFile
from fastapi.responses import FileResponse

from app.api.deps import JobsDep, ServicesDep
from app.errors import AppError, ConflictError, UnsupportedFileError
from app.schemas.api import (
    AskRequest,
    AskResponse,
    CaseSummary,
    DraftRequest,
    DraftResponse,
    UploadError,
    UploadResult,
)
from app.schemas.ocr import FieldLocation, OcrDocument
from app.storage.cases import Case

router = APIRouter(prefix="/documents")
MAX_FILES = 20


@router.post("", status_code=202)
def handle_upload(
    files: list[UploadFile], services: ServicesDep, jobs: JobsDep
) -> UploadResult:
    """Create a case per file and process them in the background."""
    if len(files) > MAX_FILES:
        raise UnsupportedFileError(f"Upload at most {MAX_FILES} files at a time.")
    limit = services.settings.max_upload_mb * 1024 * 1024
    accepted: list[CaseSummary] = []
    errors: list[UploadError] = []
    first_error: AppError | None = None
    for file in files:
        name = file.filename or "upload"
        try:
            case = services.pipeline.register(file.file.read(limit + 1), name)
        except AppError as error:
            first_error = first_error or error
            errors.append(
                UploadError(filename=name, code=error.code, message=error.message)
            )
            continue
        accepted.append(CaseSummary.from_case(case))
        jobs.submit(partial(services.pipeline.process, case.id))
    if first_error and not accepted:
        raise first_error
    return UploadResult(documents=accepted, errors=errors)


@router.get("")
def handle_list(services: ServicesDep) -> list[CaseSummary]:
    """All cases, newest first."""
    return [CaseSummary.from_case(case) for case in services.store.list()]


@router.get("/{case_id}")
def handle_get(case_id: str, services: ServicesDep) -> Case:
    """Level 1 values, supplement, checks and status."""
    return services.store.get(case_id)


@router.get("/{case_id}/file")
def handle_file(case_id: str, services: ServicesDep, page: int = 1) -> FileResponse:
    """The page image that grounding boxes refer to."""
    services.store.get(case_id)
    folder = services.store.folder(case_id)
    original = folder / f"input-{page}.png"
    if not (folder / f"page-{page}.png").is_file() and original.is_file():
        return FileResponse(original, media_type="image/png")
    return FileResponse(
        services.store.page_image(case_id, page), media_type="image/png"
    )


@router.get("/{case_id}/text")
def handle_text(case_id: str, services: ServicesDep) -> OcrDocument:
    """The canonical OCR text and block offsets."""
    return services.store.ocr(case_id)


@router.get("/{case_id}/locations")
def handle_locations(
    case_id: str, services: ServicesDep, jobs: JobsDep
) -> dict[str, list[FieldLocation]]:
    """Boxes around the printed form of each extracted value."""
    if services.store.get(case_id).state != "done":
        return {}
    return jobs.run(partial(services.pipeline.locations, case_id))


@router.post("/{case_id}/ask")
def handle_ask(case_id: str, body: AskRequest, services: ServicesDep) -> AskResponse:
    """Answer a question and ground it."""
    answer, spans = services.pipeline.ask(case_id, body.question)
    return AskResponse(
        answer=answer,
        grounding=spans,
        document_text=services.store.ocr(case_id).text,
    )


@router.post("/{case_id}/draft-reply")
def handle_draft(
    case_id: str, body: DraftRequest, services: ServicesDep
) -> DraftResponse:
    """Draft a polite reply from an answer."""
    services.store.get(case_id)
    message = services.pipeline.draft(body.question, body.answer)
    return DraftResponse(message=message)


@router.post("/{case_id}/reprocess", status_code=202)
def handle_reprocess(
    case_id: str, services: ServicesDep, jobs: JobsDep, use_cache: bool = True
) -> CaseSummary:
    """Run extraction again, optionally repeating OCR."""
    case = services.store.get(case_id)
    if case.state in {"queued", "processing"}:
        raise ConflictError("This document is already being processed.")
    case.state, case.error, case.progress = "queued", None, None
    services.store.save(case)
    jobs.submit(partial(services.pipeline.process, case_id, use_cache))
    return CaseSummary.from_case(case)


@router.delete("/{case_id}", status_code=204)
def handle_delete(case_id: str, services: ServicesDep) -> None:
    """Remove a case."""
    if services.store.get(case_id).state == "processing":
        raise ConflictError("Wait until processing finishes.")
    services.store.delete(case_id)
