# Bill Helpdesk backend

FastAPI service that reads electricity bills with a local OCR model and answers
questions about them with Gemini.

## Requirements

- Windows with an NVIDIA GPU (developed on an RTX 3060 12 GB). Other platforms
  have not been tested.
- [uv](https://docs.astral.sh/uv/). It installs Python 3.12 and every dependency;
  exact versions are locked in `uv.lock`.
- A Gemini API key.
- Disk space for the CUDA libraries and the OCR model (several GB, downloaded on
  first use).

## Setup

```bash
cp .env.example .env        # in source/, then set GEMINI_API_KEY
cd Server
uv sync
```

## Run the API and frontend

From the repository root, with GNU make installed (`choco install make`):

```bash
make setup   # once
make dev     # backend on :8000, frontend on :5173
```

Backend only:

```bash
uv run uvicorn app.main:app --port 8000
```

Interactive docs: http://localhost:8000/docs

Run one server process only. The OCR model, the job queue and the rate limiter
live in that process.

## Generate the CSV files

```bash
uv run python -m app.cli generate                  # both levels
uv run python -m app.cli generate --level 2        # one level
uv run python -m app.cli generate --bills <folder> # another folder of bills
```

Stop the API first, so that two copies of the OCR model are not on the GPU and two
processes do not share the rate limit. Results go to `output/` at the repository
root, next to `source/`. Templates are read from `source/Challenge - 002/test/csv/` (`TEMPLATES_DIR`) and
bills from `source/Challenge - 002/test/bills/` (`BILLS_DIR`); neither is modified.

Each run clears the previous results of that level. A bill that fails is left
empty and reported, and the command exits with code 1.

## Endpoints (`/api/v1`)

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | OCR loaded, key present, model, requests left today |
| POST | `/documents` | Upload `files`; processing runs in the background |
| GET | `/documents` | Case list |
| GET | `/documents/{id}` | Extracted values, checks, status and current processing step |
| GET | `/documents/{id}/file?page=1` | Page image that grounding boxes refer to |
| GET | `/documents/{id}/text` | OCR text and block offsets |
| GET | `/documents/{id}/locations` | Where each extracted value is printed |
| POST | `/documents/{id}/ask` | `{question}` to answer and grounding |
| POST | `/documents/{id}/draft-reply` | `{question, answer}` to customer message |
| POST | `/documents/{id}/reprocess` | Run again (`use_cache=false` repeats OCR) |
| DELETE | `/documents/{id}` | Remove a case |
| POST | `/batch/level1`, `/batch/level2` | Regenerate a CSV |
| GET | `/batch/jobs/{job_id}` | Progress and per-bill errors |
| GET | `/batch/{level}/download` | Download a CSV |

Errors are `{code, message}`.

## AI usage

- PaddleOCR-VL-1.8, run locally, for OCR (with its layout and chart models).
- PP-OCRv5 mobile text detection and English recognition, run locally, to box
  extracted values on the page. It does not change any extracted value.
- Gemini API (`gemini-3.5-flash-lite` by default) for extraction, answers and
  draft replies. It receives the OCR text and the page images.
- LangExtract, using the same Gemini model, to locate the text behind an answer.
- Claude Code as the coding assistant.

## Design decisions

- One pipeline serves both the API and the CSV runner.
- Gemini copies values as printed; code converts numbers and dates, so no printed
  amount is recalculated.
- Averages, differences, estimates and totals are computed in code and given to
  the model, which only words the answer.
- The 12 questions of a bill are answered in one request.
- Identical files share one case, and OCR results are cached.

## Known limitations

- OCR takes about a minute a page on an RTX 3060.
- Grounding spans index the OCR text and boxes are per layout block, not per word. Value
  highlights use separate line boxes, matched by value and nearby label, so a value
  the line reader misses is not highlighted.
  Values read only from the image have no span.
- Uploaded page images are sent to Google. On the free tier Google may use them to
  improve its products, so cover personal details first.
- There is no authentication; run it locally.
