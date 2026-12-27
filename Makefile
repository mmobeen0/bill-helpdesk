.PHONY: dev backend frontend setup

dev:
	$(MAKE) -j2 backend frontend

backend:
	cd source/Server && uv run uvicorn app.main:app --port 8000

frontend:
	cd source/helpdesk && node node_modules/vite/bin/vite.js

setup:
	cd source/Server && uv sync
	cd source/helpdesk && npm ci
