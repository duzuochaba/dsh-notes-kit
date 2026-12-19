# Notes · dsh-notes-kit

English | [中文](README.zh.md)

> A DeepSeek Harness (DSH) plugin · version 0.1.0

Write, edit and save notes in a right-side tab — and **send a note straight into the current conversation**. The main panel lays every note out as a card wall. Two more tabs: **Search** (local full-text search across conversations, memory, knowledge, skills, plugins and notes — no model calls, no tokens) and **Translate** (Chinese ↔ English, five variants per request, using DSH's default model or a configured local model; history and choices stay on this machine).

**What it saves you:** notes and conversation material become searchable locally and can be sent into the current conversation with one click — less hunting and copy-pasting.

![Notes main panel: four fictional demo notes laid out as cards.](docs/screenshot.jpg)

> Screenshot: real DSH UI with fictional demo data; no real account or project is shown.


## Where it lives

| Place | What it is |
|---|---|
| Bottom-left "Notes" button | From any screen, open / close the floating window. Draggable and resizable (right edge / bottom edge / corner); position and size are remembered; draft survives closing. Same Write / Recent / Search / Translate tabs. |
| Right sidebar "Notes" tab | Four tabs: **Write** (editor fills the height; Save / Send at the bottom, Delete when editing), **Recent** (click to expand; edit or send), **Search**, **Translate**; an "open full page ↗" link on the right |
| Left-sidebar "Notes" entry → main panel | All notes as cards; click a card to edit in a dialog (save / delete); "New note" in the header |
| Right sidebar "+" | First-time entry: "+" → Notes |

## How to use

1. Open the floating window from the bottom-left Notes icon, or right sidebar "+" → Notes. Type in Write.
2. Click **Save** (or `Cmd/Ctrl + Enter`) — written to a local file.
3. Click **Send to conversation** (or expand one in Recent and send): saves first, then inserts the body as a user message into the current conversation. With **no session open** (workspace page / main panel), it opens a new session in the current workspace and fills the composer — you press Enter to send.
4. **Search**: type at least 2 characters. Searches local **conversations** (user messages and assistant text), **memory**, **knowledge**, **skills**, **plugins** (README and docs) and **notes**. Space-separated terms must all match. Results are grouped by source with highlighted terms. Clicking a conversation jumps back to it; clicking a note opens it in the editor; clicking a memory / knowledge / skill / plugin file opens it in the right-side document preview (needs a current session). No model calls, no tokens. The first search builds a local index (tens of seconds, progress shown); later searches are incremental by mtime+size and millisecond-fast.
5. **Translate**: pick the model — "main model" is DSH's configured default, "local model" is configured in this plugin; if no local model is available only the main model is listed. Pick direction Auto / zh→en / en→zh; enter the source text; click Translate (or `Cmd/Ctrl + Enter`). The model returns five variants (literal / natural / concise / colloquial / formal); the newest history entry expands and you click the one you choose. History keeps the source, model and five variants; change your pick any time.

In the main panel, click any card to edit or delete; saving syncs to the right side.

## Before you install

- **Data**: notes in `~/.dsh/notes/notes.json` (atomic whole-file rewrite, 0600); translation history in `~/.dsh/notes/translations.json` (created on first translation). Change the directory via `dataDir`; per-note limit `maxBody` (default 50,000 chars), total `maxNotes` (default 2,000, oldest dropped). One translation accepts `translation.maxChars` (default 2,000 chars); history keeps `translation.maxHistory` (default 500, oldest dropped).
- **Translation models (optional)**: uses DSH's `llm` service. The main model is read live from DSH's default selection (`agentDefaultModel.currentSelection()`). The local model comes from `translation` in `cordis.patch.yml`: example defaults `provider: omlx-local`, `model: Qwen4-35B-A3B-oQ4e-mtp`, `label: 本地 Qwen4`, `reasoningEffort: off`, `maxTokens: 2400`, `temperature: 0.8`, `timeoutMs: 300000`, `defaultTimeoutMs: 120000` (replace with your own local model). Availability is checked against the runtime `llm` service, not just config. Explicitly chosen engines never silently switch; unavailable engines report the reason and keep the source text. Each record stores `engine: { id, name, provider, model }`.
- **Waiting**: local models can be slow; the UI shows a running timer. Default timeout is 300 s for the local model and 120 s for the main model. The source text is kept while waiting.
- **Five variants or it fails**: output must parse into exactly five distinct translations; otherwise it asks once more, then reports an error without writing a record.
- **Dependencies**: DSH `^0.3.0-rc.4`; no npm dependencies.
- **HTTP routes**: `/notes/list`, `/notes/save`, `/notes/delete`, `/notes/send`, `/notes/translations`, `/notes/translate`, `/notes/translations/select`, `/notes/translations/engine`, `/notes/search?q=…` — registered on the DSH web server (DSH access control applies) and only serve the local page.
- **Search index**: `~/.dsh/cache/notes-search/index.db` (SQLite FTS5 trigram), derived data; deleted indexes are rebuilt. Sources: `~/.dsh/sessions` logs (only human `user` text, assistant `text` blocks and session titles — no reasoning, tool call/results, system prompts or other injected messages), `~/.dsh/notes/notes.json`, plus by default the author's `~/智能体/{记忆,知识,技能,插件}` and `~/.dsh/skills` trees (missing directories are skipped). Roots and index dir live in the `search` section of `cordis.patch.yml`. Files over `maxFileBytes` (default 1.5 MB) are skipped.
- **How search stays cheap**: no embeddings, no vector DB, no LLM calls, no tools, no system-prompt injection; only short snippets are returned to the UI. Each search first reconciles changed sources and waits for the incremental refresh, so freshly written notes/conversations are searchable immediately.
- **Send semantics**: with a current session, send into it; without one, the floating window opens a new session in the current (or most recent) workspace, fills the composer, and **does not send**. The right sidebar and the floating window share the same path; failures surface as errors, never as a fake "sent".
- **Drafts**: the right sidebar keeps a per-session draft in `sessionStorage`; the floating window's draft is independent and survives closing. Not guaranteed across app restarts.
- **No tools**: no model tools, no system-prompt injection. Notes are written and sent by a person; translation is invoked by a person through DSH's `llm` service; search runs locally.

## Boundaries

- No rich text, images, attachments, tags or multi-device sync; **search is local keyword full-text** (no semantic / synonym / cross-lingual search), and never searches reasoning, tool results or system injections.
- No "send to a specific session or friend": current session, or a new session in the current workspace with a draft that is not auto-submitted.
- The main panel cannot send (no current session id); sending lives in the right-side tab and the floating window, both following the current session.
- Notes live in the plugin's own files, not in session logs; uninstalling the plugin does not delete note files.
- Translation is Chinese ↔ English only; mixed text can pick a direction manually.
- The five variants are five styles from one model call, not a vote by five models.
- Model sources are limited to DSH's default main model and the configured local model; no arbitrary provider dropdown and no silent model switching.
- Each translation entry stores only the latest choice, not a full change log.
- Search is local only; the index is a derived cache. Conversations searchable are human-source user messages and assistant text blocks (subagent sessions included); message tails beyond 200k characters are not indexed.

## Docs

- [Design document](docs/DESIGN.md)

## License

[MIT](LICENSE)
