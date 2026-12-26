"""Builds the services shared by the API and the command line."""

from dataclasses import dataclass

from app.config import Settings
from app.services.batch import BatchRunner
from app.services.grounding import Grounder
from app.services.llm import GeminiGateway
from app.services.ocr import OcrEngine, OcrService, PaddleOcrEngine
from app.services.pipeline import Pipeline
from app.storage.cases import CaseStore


@dataclass
class Services:
    """Everything a request needs."""

    settings: Settings
    store: CaseStore
    engine: OcrEngine
    llm: GeminiGateway
    pipeline: Pipeline
    batch: BatchRunner


def build_services(
    settings: Settings,
    engine: OcrEngine | None = None,
    llm: GeminiGateway | None = None,
    grounder: Grounder | None = None,
) -> Services:
    """Wire the services; tests pass fakes for the engine and Gemini."""
    store = CaseStore(settings.data_dir / "cases")
    engine = engine or PaddleOcrEngine(settings)
    llm = llm or GeminiGateway(settings)
    pipeline = Pipeline(
        settings,
        store,
        OcrService(settings, engine),
        llm,
        grounder or Grounder(llm),
    )
    return Services(
        settings, store, engine, llm, pipeline, BatchRunner(settings, pipeline)
    )
