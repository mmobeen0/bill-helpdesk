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
