# Bill Helpdesk

Reads electricity bills with a local OCR model and answers questions about them
with Gemini.

## Quick start

```bash
cp source/.env.example source/.env   # then set GEMINI_API_KEY in source/.env
make setup                           # first time only
make dev                             # app on http://localhost:5173
```

Requirements and details are in [source/README.md](source/README.md).

## Demo

[Watch the demo video](demo/demo.mp4) (3 minutes).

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

## Layout

| Folder | Contents |
|---|---|
| `source/` | App and solution code |
| `output/` | `level1.csv` and `level2.csv` |
| `trajectory/` | AI interaction history and prompts |
| `demo/` | Demo video |
