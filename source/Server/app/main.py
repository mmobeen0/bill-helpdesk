"""FastAPI application."""

import logging
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import batch, documents, health
from app.config import get_settings
from app.container import Services, build_services
from app.errors import AppError
from app.services.jobs import Jobs
from app.services.ocr import PaddleOcrEngine
from app.storage.cases import ErrorInfo

logger = logging.getLogger(__name__)


def _error(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse({"code": code, "message": message}, status_code=status)


def _handle_app_error(request: Request, error: Exception) -> JSONResponse:
    assert isinstance(error, AppError)
    return _error(error.status_code, error.code, error.message)


def _handle_validation(request: Request, error: Exception) -> JSONResponse:
    assert isinstance(error, RequestValidationError)
    first = error.errors()[0]
    where = ".".join(str(part) for part in first["loc"][1:])
    return _error(422, "invalid_request", f"{where}: {first['msg']}")


def _handle_unexpected(request: Request, error: Exception) -> JSONResponse:
    logger.error("Unhandled error", exc_info=error)
    return _error(500, "internal_error", "Something went wrong.")


def _fail_interrupted(services: Services) -> None:
    for case in services.store.list():
        if case.state in {"queued", "processing"}:
            case.state = "failed"
            case.error = ErrorInfo(
                code="interrupted", message="The server stopped. Reprocess the bill."
            )
            services.store.save(case)


def create_app(services: Services | None = None) -> FastAPI:
    """Build the app; tests pass in services with fakes."""

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncGenerator[None]:
        active = services or build_services(get_settings())
        app.state.services = active
        app.state.jobs = Jobs(active.batch)
        _fail_interrupted(active)
        if isinstance(active.engine, PaddleOcrEngine):
            app.state.jobs.submit(active.engine.load)
        yield
        app.state.jobs.shutdown()

    app = FastAPI(title="Bill Helpdesk API", lifespan=lifespan)
    origins = (services.settings if services else get_settings()).cors_origins
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.add_exception_handler(AppError, _handle_app_error)
    app.add_exception_handler(RequestValidationError, _handle_validation)
    app.add_exception_handler(Exception, _handle_unexpected)
    for module in (health, documents, batch):
        app.include_router(module.router, prefix="/api/v1")
    return app


logging.basicConfig(level=logging.INFO)
app = create_app()
