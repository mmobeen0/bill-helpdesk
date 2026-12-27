# Bill Helpdesk frontend

React 19, TypeScript, Vite, Tailwind CSS 4 and shadcn/ui. Requires Node.js 26.

## Run

From the repository root, `make setup` installs both apps and `make dev` starts them.
The UI runs on http://localhost:5173 and proxies `/api` to the backend on port 8000.

In this folder:

| Command | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Type check and production build |
| `npm run lint` | ESLint |
| `npm test` | Unit tests |

## Screens

- **Desk**: how many bills need review, why each one was flagged, provider totals and upload, with search and provider and amount filters.
- **Bills**: upload, search, filter and sort.
- **Bill**: the bill image beside its details, bill check, consumption history,
  OCR text and questions with a draft reply.
  Adding a bill opens this screen, which shows each processing step while it
  runs. The steps are real; the bar within a step is an estimate.
- **Export**: generate and download `level1.csv` and `level2.csv`.

Hovering a value on the Details tab boxes where it is printed. Question sources
and the Text tab highlight whole OCR blocks, so a table highlights as one. Questions and drafts are kept in the browser's local storage.

## Layout

`src/components/effects/` holds the animated backdrop, custom cursor, panel
highlight and smooth scrolling. The sidebar switches them off, and they stay off
when the system asks for reduced motion.

`src/features/` holds one folder per screen, `src/components/` shared UI,
`src/lib/` the API client and formatting, `src/store/` Zustand stores.
Theme colors are the CSS variables in `src/index.css`; type is Geist, with Noto
Naskh Arabic for Urdu. The logo is `public/logo.svg`.
