.PHONY: dev backend frontend setup

dev:
	$(MAKE) -j2 backend frontend

backend:
	cd Server && uv run uvicorn app.main:app --port 8000

frontend:
	cd helpdesk && npm run dev

setup:
	cd Server && uv sync
	cd helpdesk && npm ci
