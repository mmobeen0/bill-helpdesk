import io
from typing import Any

from PIL import Image

from app.container import Services
from app.errors import ModelError


def png_bytes() -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (10, 10), "white").save(buffer, "PNG")
    return buffer.getvalue()


def test_progress_names_each_step_and_clears_when_done(services: Services) -> None:
    saved: list[tuple[str, str | None]] = []
    save = services.store.save

    def record(case: Any) -> None:
        saved.append((case.state, case.progress and case.progress.stage))
        save(case)

    services.store.save = record
    case = services.pipeline.register(png_bytes(), "bill.png")
    done = services.pipeline.process(case.id)

    assert saved[1:] == [
        ("processing", None),
        ("processing", "reading"),
        ("processing", "extracting"),
        ("processing", "checking"),
        ("done", None),
    ]
    assert done.progress is None


def test_progress_keeps_the_step_that_failed(services: Services) -> None:
    services.pipeline.llm.fail = True  # type: ignore[attr-defined]
    case = services.pipeline.register(png_bytes(), "bill.png")
    try:
        services.pipeline.process(case.id)
    except ModelError:
        pass

    failed = services.store.get(case.id)
    assert failed.state == "failed"
    assert failed.progress and failed.progress.stage == "extracting"
