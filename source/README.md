# Bill Helpdesk

Reads electricity bills with a local OCR model and answers questions about them
with Gemini.

## Requirements

- Windows with an NVIDIA GPU
- [uv](https://docs.astral.sh/uv/) (installs Python and the backend packages)
- [Node.js](https://nodejs.org/) 20.19+ or 22.12+
- GNU make (`choco install make`)
- A Gemini API key

## Environment variables

All commands run from the repository root. Copy the example file:

```bash
cp source/.env.example source/.env
```

Then set your key in `source/.env`:

```
GEMINI_API_KEY=your-api-key-here
```


## Run

```bash
make setup   # first time only: installs backend and frontend packages
make dev     # starts both
```

- App: http://localhost:5173
- API docs: http://localhost:8000/docs

To start one side only, use `make backend` or `make frontend`.

The first bill takes longer because the OCR models (several GB) are downloaded on
first use.

## Models and services

OCR runs locally with [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR):

| Model | Used for |
|---|---|
| [PaddleOCR-VL-1.8](https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.8) | OCR: reads the bill page |
| [PP-DocLayoutV4](https://huggingface.co/PaddlePaddle/PP-DocLayoutV4) | Page layout detection, part of the PaddleOCR-VL pipeline |
| [PP-LCNet_x1_0_doc_ori](https://huggingface.co/PaddlePaddle/PP-LCNet_x1_0_doc_ori) | Page orientation, part of the PaddleOCR-VL pipeline |
| [PP-OCRv5_mobile_det](https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_det) | Finds text lines, to highlight values on the bill |
| [en_PP-OCRv5_mobile_rec](https://huggingface.co/PaddlePaddle/en_PP-OCRv5_mobile_rec) | Reads those lines, to highlight values on the bill |

Language model and services:

- **Gemini API** (Google): extraction, answers and draft replies. It receives the
  OCR text and the page images.
- **Default model:** `gemini-3.5-flash-lite`. To use another, set `GEMINI_MODEL` in
  `source/.env`. If the name is not valid, the default is used.
- **[LangExtract](https://github.com/google/langextract):** finds the bill text behind
  an answer, using the same Gemini model.

AI coding assistant used to write the code: Claude Code.
