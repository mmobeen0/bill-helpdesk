import csv
import json
import time
from pathlib import Path

from fastapi.testclient import TestClient

from app.config import Settings
from app.container import Services
from app.main import create_app
from tests.conftest import png_bytes


def read(path: Path) -> list[dict[str, str]]:
    with path.open(encoding="utf-8", newline="") as handle:
        return list(csv.DictReader(handle))


def test_batch_keeps_order_and_reuses_ocr(services: Services) -> None:
    assert services.batch.run("level1").failed == {}
    rows = read(services.batch.output_path("level1"))
    assert [row["bill_id"] for row in rows] == ["KESC_2", "KESC_1"]
    assert json.loads(rows[0]["json"])["provider"] == "KE"
    assert "\n" not in rows[0]["json"]

    assert services.batch.run("level2").failed == {}
    answers = read(services.batch.output_path("level2"))
    assert [row["answer"] for row in answers] == ["Re Q1", "Re Q1"]
    assert answers[0]["question"] == "Why, so high?"
    assert services.engine.reads == 2  # type: ignore[attr-defined]


def test_rerun_clears_old_results_when_bills_fail(services: Services) -> None:
    services.batch.run("level1")
    services.llm.fail = True  # type: ignore[attr-defined]
    result = services.batch.run("level1")
    assert set(result.failed) == {"KESC_1", "KESC_2"}
    assert [row["json"] for row in read(Path(result.output))] == ["", ""]


def test_upload_ask_and_errors(services: Services, settings: Settings) -> None:
    with TestClient(create_app(services)) as client:
        files = [
            ("files", ("bill.png", png_bytes(), "image/png")),
            ("files", ("notes.txt", b"hello", "text/plain")),
        ]
        upload = client.post("/api/v1/documents", files=files)
        assert upload.status_code == 202
        assert upload.json()["errors"][0]["code"] == "unsupported_file"
        case_id = upload.json()["documents"][0]["id"]
        url = f"/api/v1/documents/{case_id}"
        for _ in range(100):
            case = client.get(url).json()
            if case["state"] == "done":
                break
            time.sleep(0.05)
        assert case["status"] == "Ready"

        found = client.get(f"{url}/locations").json()
        assert found["units_consumed"][0]["page"] == 1

        ask = client.post(f"{url}/ask", json={"question": "Why?"})
        assert ask.json() == {
            "answer": "Re Q",
            "grounding": [],
            "document_text": "151 units\n\n",
        }
        assert client.get(f"{url}/file").headers["content-type"] == "image/png"
        assert client.post(f"{url}/ask", json={"question": " "}).status_code == 422
        missing = client.get("/api/v1/documents/..%2F..")
        assert missing.status_code == 404
        only_bad = client.post("/api/v1/documents", files=files[1:])
        assert only_bad.status_code == 415
        assert client.delete(url).status_code == 204
        assert client.get(url).json()["code"] == "not_found"
