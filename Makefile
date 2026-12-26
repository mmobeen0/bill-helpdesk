.PHONY: dev backend frontend setup

dev:
	$(MAKE) -j2 backend frontend

backend:
	cd Server && uv run uvicorn app.main:app --port 8000

frontend:
	cd helpdesk && node node_modules/vite/bin/vite.js

setup:
	cd Server && uv sync
	cd helpdesk && npm ci
