# Backend plan: Bill Helpdesk (Challenge 002)

Status: implemented. See README.md for setup and commands.

## 1. Decisions

| Area | Choice | Why |
|---|---|---|
| Runtime | Python 3.12 | The installed 3.15 is not a supported Paddle target |
| Packages | `uv` only, no `pip` | `uv add`, `uv run`, committed `uv.lock` |
| API | FastAPI + Pydantic | As requested |
| OCR | PaddleOCR-VL-1.8, in-process, PaddlePaddle GPU backend | Documented route for full-page parsing; the Transformers route does element-level only |
| LLM | `google-genai`, default `gemini-3.5-flash-lite` | `GEMINI_MODEL` overrides it when valid |
| Grounding | LangExtract over the OCR text | Returns character intervals |
| Storage | One folder per case on disk (JSON + original file) | Survives restarts, no database to set up |

The CSV runner and the app call the same services. The guide requires this.

The Paddle GPU wheel comes from Paddle's own index, set in `pyproject.toml` (to be confirmed in the OCR spike):

```toml
[[tool.uv.index]]
name = "paddle-cu126"
url = "https://www.paddlepaddle.org.cn/packages/stable/cu126/"
explicit = true

[tool.uv.sources]
paddlepaddle-gpu = { index = "paddle-cu126" }
```

## 2. Pipeline

```
upload (jpg/png/webp/bmp/tiff/pdf)
  -> ingest     validate, hash, fix EXIF rotation, store
  -> ocr        PaddleOCR-VL -> OcrDocument (text + blocks with offsets and boxes)
  -> extract    Gemini structured output -> BillRecord
  -> normalize  deterministic cleanup -> Level 1 JSON
  -> check      four bill checks + case status (pure code)
  -> answer     facts computed in code + Gemini wording
  -> ground     LangExtract -> character spans (every answer the app returns)
```

Gemini receives the OCR text and the page images, for both extraction and answering.

### 2.1 OCR

- Load the model once at startup. One GPU, so a lock serialises inference, run in a worker thread so the API stays responsive.
- Turn on orientation classification and unwarping, which are off by default. The bills include tilted photos. Compare results with them on and off.
- Cache results by file hash plus OCR settings, so reruns skip OCR.
- Build one canonical `document_text` from the blocks in reading order, recording each block's `start`, `end`, `page` and `bbox`. Tables are flattened to readable rows. Every span refers to this exact string.

### 2.2 Extraction

The Level 1 schema is not enough for Level 2. The questions ask about 12 months of units, payment history, net metering, late surcharges and the fuel adjustment month. So extraction returns:

- `BillRecord.level1`: exactly the fields in guide section 5.1.
- `BillRecord.supplement`: monthly history (units, amount, payment), late surcharge tiers, fuel adjustment month, net metering evidence, multiplying factor.

`normalize` handles commas and `Rs.`, `CR` as negative, date formats, zero charge lines and enum values. It never recalculates a printed amount.

Gemini gets the OCR text and the page images. The OCR text is the primary source; the image resolves layout, table columns, history charts and unclear characters. Keep tables structured in `document_text`, and test PaddleOCR-VL's chart recognition (off by default) on the consumption history charts.

### 2.3 Level 2 answers

- `facts.py` computes averages, highest month, year-on-year change, summer minus winter, 3-month trend, next-month estimate, monthly set-aside and estimated bill.
- The prompt holds the OCR text, the page images, the question and the computed figures. Gemini writes the answers and does no arithmetic of its own.
- All 12 questions for a bill go in one request: 10 requests instead of 120.
- A missing value produces "the bill doesn't show this", not a guess. Estimates are labelled with their method.

### 2.4 Grounding

Grounding is not a request option. Every answer from the app comes with whatever grounding is available.

LangExtract extracts verbatim spans; it is not a question-answering library. So the endpoint makes two calls:

1. Answer the question (same code as Level 2).
2. Run LangExtract on `document_text` to pull the verbatim evidence for that question and answer.

Spans with `char_interval = None` are dropped. Each remaining span is mapped to its OCR block, giving `page` and `bbox` for image highlighting later (block level, not word level). The response includes `document_text`, so the frontend offsets always match. An inferred or computed value has no span of its own. Its input figures are grounded instead, where they appear in the text. If nothing can be grounded, or the grounding call fails, the answer is still returned with `grounding: []`.

Grounding comes from the OCR text. A value Gemini read only from the image (for example from a chart) has no span.

The batch CSV run skips grounding: `level2.csv` has no column for it, and it would add one request per question (120 per run).

LangExtract settings: `max_workers=1`, one pass, `max_char_buffer` large enough to keep a bill in one chunk, so one question costs one call.

### 2.5 Gemini client and rate limits

A single gateway used by every Gemini call, including LangExtract:

| Setting | Env var | Value |
|---|---|---|
| Requests per minute | `GEMINI_RPM` | 15 |
| Requests per day | `GEMINI_RPD` | 500 |
| Per-request timeout | `GEMINI_TIMEOUT_SECONDS` | 20 |
| Retries on timeout, per-minute 429 and 503 | `GEMINI_MAX_RETRIES` | 3 |

- **Per minute:** requests are spaced 4.3 s apart (60 / 15, plus a small margin). Retries wait their turn too.
- **Per day:** a counter saved on disk, reset at midnight Pacific. When the quota is used up, fail at once instead of retrying. `/health` shows what is left.
- **Tokens per minute (250k):** not expected to bind. Even at 10k tokens a request, 14 requests a minute is 140k. Log actual usage to confirm.
- **Timeout:** 20 s is a starting point. Tune it after timing real calls, especially the 12-question one.

A full run of both CSVs is about 20 requests, so the daily limit allows about 25 runs. An interactive question costs 2 requests. The limits above are for the default model; change them if `GEMINI_MODEL` points elsewhere.

Model selection at startup: if `GEMINI_MODEL` is set, check it against the models API. If it is invalid, log a warning and use the default. `/health` reports the model in use.

## 3. Endpoints (`/api/v1`)

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | OCR loaded, API key present, active model |
| POST | `/documents` | Upload one or more files, create cases, start processing (202) |
| GET | `/documents` | Case list: provider, month, payable, due date, status |
| GET | `/documents/{id}` | Level 1, supplement, checks, status, processing state |
| GET | `/documents/{id}/file` | Original upload (`?page=n` renders a PDF page) |
| GET | `/documents/{id}/text` | `document_text` and block offsets |
| POST | `/documents/{id}/ask` | `{question}` -> answer + grounding |
| POST | `/documents/{id}/draft-reply` | Polite message from an answer |
| POST | `/documents/{id}/reprocess` | Rerun, optionally bypassing the OCR cache |
| DELETE | `/documents/{id}` | Remove a case |
| POST | `/batch/level1` | Regenerate `level1.csv` (202 + job id) |
| POST | `/batch/level2` | Regenerate `level2.csv` (202 + job id) |
| GET | `/batch/jobs/{job_id}` | Progress and per-bill errors |
| GET | `/batch/{level}/download` | Download the CSV |

Ask response:

```json
{
  "answer": "You used less. This month shows 151 units ...",
  "grounding": [
    {"text": "151", "start": 412, "end": 415, "page": 1,
     "bbox": [88, 310, 640, 402], "match": "exact"}
  ],
  "document_text": "..."
}
```

Errors use one shape, `{code, message}`: unsupported file (415), too large (413), unreadable image or not an electricity bill (422), missing API key (503), model error (502), rate limited (429).

## 4. CSV generation

- Templates are read from `Challenge - 002/test/csv/` and never modified. Results go to `output/`, matching the submission layout.
- Each run starts by clearing that level's column (JSON for Level 1, answers for Level 2), then writes after every bill so progress is visible.
- `bill_id`, question text, column names and row order are preserved. Written with the `csv` module, UTF-8, compact single-line JSON.
- Level 2 reuses the stored case record and extracts first if there is none.
- A failed bill is left empty and reported. The guide forbids empty cells at submission, so rerun until the job reports no errors.
- Only one batch job runs at a time (409 otherwise).
- Also a command, for the README: `uv run python -m app.cli generate --level all`.

## 5. Layout

```
Server/
  pyproject.toml
  app/
    main.py            app factory, lifespan (model load)
    config.py          settings from .env
    errors.py
    cli.py
    api/               health.py, documents.py, batch.py
    schemas/           bill.py, ocr.py, api.py
    services/
      ingest.py  ocr.py  llm.py  extraction.py  normalize.py
      checks.py  facts.py  answering.py  grounding.py
      pipeline.py      single orchestration used by API and CLI
      batch.py
    storage/cases.py
    prompts/           extract.md, answer.md, ground.py (LangExtract examples)
  tests/
  data/                gitignored: uploads, OCR cache
output/                level1.csv, level2.csv
```

Tooling per `CLAUDE.MD`: ruff, pyrefly, pytest with anyio. Tests fake OCR and Gemini, and focus on `normalize`, `checks`, `facts`, CSV writing and span offsets.

## 6. Build order

1. **OCR spike.** Install Paddle, run the 5 training bills, check output shape, table format, Urdu, speed and VRAM. This is the biggest risk.
2. LLM gateway, extraction, normalize. Check the training bills by hand.
3. Facts, answering, CSV command. **First full submission files exist here.**
4. API, case storage, checks, status, draft reply.
5. LangExtract grounding and the ask endpoint.
6. README, `.env.example`, `trajectory/` (required by guide section 8.5).

## 7. Risks

- **Paddle on Windows.** The 1.8 card does not document native Windows. Fallbacks: the llama.cpp backend or the official Docker image. OCR sits behind one interface so the backend can change.
- **VRAM.** No official figure. A 12 GB RTX 3060 is likely enough, to be confirmed in step 1.
- **Urdu.** Arabic is benchmarked; Urdu is not mentioned in the pages read.
- **Reproducibility.** Graders may not have a GPU. State the requirement in the README.
- **LangExtract offsets.** Confirm in a test that `text[start:end]` equals the extracted text.

## Sources

- [PaddleOCR-VL-1.8 model card](https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.8)
- [PaddleOCR-VL usage guide](https://www.paddleocr.ai/latest/en/version3.x/pipeline_usage/PaddleOCR-VL.html)
- [PaddleOCR installation](https://www.paddleocr.ai/latest/en/version3.x/installation.html)
- [LangExtract on PyPI](https://pypi.org/project/langextract/) and [GitHub](https://github.com/google/langextract)
- [Gemini models](https://ai.google.dev/gemini-api/docs/models)
