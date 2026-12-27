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

## Layout

| Folder | Contents |
|---|---|
| `source/` | App and solution code |
| `output/` | `level1.csv` and `level2.csv` |
| `trajectory/` | AI interaction history and prompts |
