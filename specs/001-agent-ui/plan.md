# Implementation Plan: Agent User Interface

**Branch**: `001-agent-ui` | **Date**: 2026-05-21 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-agent-ui/spec.md`

## Summary

Build a simple web interface for the loop-agent orchestrator that provides a form-based UI for configuring agent jobs, running them, and monitoring progress in real time. The interface uses a retro 2000s aesthetic (basic HTML tables, simple inline CSS, no frameworks). All data is sourced from existing JSON files (`agent.config.json`, `run-status.json`, `result.json`, `validation.json`) and the `runs/` directory structure. The existing CLI remains fully operational and unchanged — the web UI acts as a frontend layer that spawns the CLI process and reads its output artifacts.

## Technical Context

**Language/Version**: JavaScript (CommonJS), Node.js 18+

**Primary Dependencies**: Node.js built-in modules only — `node:http`, `node:fs`, `node:fs/promises`, `node:path`, `node:child_process`, `node:url`. No npm packages.

**Storage**: Filesystem only — existing `runs/` directory structure, `agent.config.json`, and per-run JSON artifacts. No database.

**Testing**: Manual testing via browser; existing CLI behavior remains unchanged.

**Target Platform**: Linux, macOS, Windows — same as existing CLI.

**Project Type**: CLI tool with an optional web UI addon.

**Performance Goals**: Page load under 1 second; progress polling interval of 1-2 seconds; no noticeable impact on CLI execution performance.

**Constraints**: 
- Zero npm dependencies (constitution Principle I)
- CLI-first behavior preserved (constitution Principle II)
- Retro 2000s aesthetic: HTML tables, basic CSS, no JavaScript frameworks, minimal JS for polling
- All data from existing JSON files and folder structure
- Web server runs on a configurable port (default 8080)

**Scale/Scope**: Single-user local tool — one browser tab, one machine.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Justification |
|-----------|--------|---------------|
| I. Zero-Dependency (NON-NEGOTIABLE) | PASS | Web server uses only `node:http` and built-in modules. No npm packages. |
| II. CLI-First Interface | PASS | CLI (`node src/index.js`) remains unchanged. Web UI is an optional addon that spawns the CLI process. All functionality remains accessible via CLI. |
| III. Validation-Driven (NON-NEGOTIABLE) | PASS | Web UI reads validation results from existing `validation.json` files. No change to validation logic. |
| IV. Self-Contained Runs | PASS | Web UI reads from existing `runs/` structure. No changes to run directory format or artifact layout. |
| V. Observability | PASS | Web UI displays existing observability artifacts (`output.txt`, `validation.json`, `run-status.json`, `result.json`). No changes to how they are produced. |

All gates pass. No violations to justify.

## Project Structure

### Documentation (this feature)

```text
specs/001-agent-ui/
├── plan.md              # This file (/speckit.plan command output)
├── research.md          # Phase 0 output (/speckit.plan command)
├── data-model.md        # Phase 1 output (/speckit.plan command)
├── quickstart.md        # Phase 1 output (/speckit.plan command)
├── contracts/           # Phase 1 output (/speckit.plan command)
└── tasks.md             # Phase 2 output (/speckit.tasks command - NOT created by /speckit.plan)
```

### Source Code (repository root)

```text
src/
├── index.js             # Existing CLI entry point (UNCHANGED)
├── runner.js            # Existing runner logic (UNCHANGED)
├── storage.js           # Existing storage logic (UNCHANGED)
├── server.js            # NEW: HTTP server for web UI
├── routes.js            # NEW: Route handlers (config, run, progress, runs list)
└── ui/
    ├── index.html       # NEW: Main page (2000s-style HTML with inline CSS)
    └── style.css        # NEW: Retro stylesheet (basic colors, table borders, fonts)

public/
└── (served static by server.js — index.html, style.css)

agent.config.json        # Existing config (UNCHANGED)
```

**Structure Decision**: Add `server.js`, `routes.js`, and a `ui/` directory under `src/` for the web server and static assets. The existing `src/index.js`, `src/runner.js`, and `src/storage.js` remain completely unchanged. The web server is launched via a new script entry point (`node src/server.js`) or a new npm script (`npm run server`).

## Complexity Tracking

No constitution violations. No complexity tracking entries needed.
