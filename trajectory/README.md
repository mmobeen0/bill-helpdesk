# AI trajectory

- `claude-code/`: Claude Code session history in its original JSONL format, one file
  per session, with subagent runs under `<session id>/subagents/`.
- `ai-api-prompts/`: the prompts the app sends to the Gemini API, copied from
  `source/Server/app/prompts/`.

Edits made for publishing: API keys and email addresses are redacted, images and
other binary data are omitted, internal harness records are dropped, and history
about GitHub account setup, unrelated to the app, is left out.
