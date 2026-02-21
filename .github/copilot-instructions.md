# Copilot instructions for this repository

## Build, test, and lint commands
- Install dependencies: `npm install`
- Run the app: `npm start` (starts `node server.js` on `http://localhost:3000`)
- There are currently no `build`, `test`, or `lint` scripts in `package.json`.
- Single-check API validation (manual): start the app, then POST to `/api/standup` with one repo path payload and verify JSON response/error.

## High-level architecture
- The app is a single Express server in `server.js` plus static frontend files under `public/`.
- `server.js` serves static assets and exposes one JSON endpoint: `POST /api/standup`.
- `/api/standup` is local-only git parsing:
  - validates `repoPath` (string, non-empty, absolute, local filesystem path),
  - resolves path with `fs.realpathSync`,
  - verifies git repo with `git rev-parse --is-inside-work-tree`,
  - reads yesterday/today commits via `git log`,
  - returns `{ yesterday: Commit[], today: Commit[] }` where each commit is `{ message, author }`.
- The frontend logic is inline in `public/index.html` (no framework). It submits repo path to `/api/standup`, renders Yesterday/Today, and manages Blockers client-side.
- Blockers are not part of server output; they are user-managed in browser localStorage.

## Key conventions in this codebase
- Keep backend minimal: one endpoint (`/api/standup`) with consistent JSON error responses (`{ "error": "..." }`) and appropriate status codes (400 for input/repo issues, 500 for git failures).
- Git interaction is CLI-based with `execFileSync` and argument arrays (`git -C <repoPath> ...`), with explicit command timeouts.
- Commit parsing uses stable delimiters (`%x1f` field separator, `%x1e` record separator) to reduce parsing ambiguity.
- Frontend state persists under localStorage key `standupGenerator.settings.v1` with validated shape (`rememberRepoPath`, `repoPath`, `blockers`).
- UI remains vanilla HTML/CSS/JS (no frontend framework, no additional backend framework beyond Express).
- Repository contribution policy: this repo does not accept PRs (`CONTRIBUTING.md`).
