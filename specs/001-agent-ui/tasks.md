---

description: "Task list for Agent User Interface implementation"
---

# Tasks: Agent User Interface

**Input**: Design documents from `/specs/001-agent-ui/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/api.md

**Tests**: Not requested — no test tasks generated. Manual validation via quickstart.md.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- **Single project**: `src/`, `public/` at repository root
- All new files under `src/` alongside existing `index.js`, `runner.js`, `storage.js`

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization — add web server entry point and static asset directories

- [x] T001 [P] Create `src/ui/` directory for static HTML/CSS assets
- [x] T002 [P] Create `src/server.js` — HTTP server entry point using `node:http`
- [x] T003 [P] Create `src/routes.js` — API route handler module
- [x] T004 Add `server` script to `package.json` (`"server": "node src/server.js"`)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core HTTP server infrastructure that ALL user stories depend on

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [x] T005 Implement HTTP server in `src/server.js` — listen on configurable port (env `LOOP_AGENT_UI_PORT` or `--port` arg, default 8080), serve static files from `src/ui/` for `/`, route `/api/*` to handlers in `src/routes.js`
- [x] T006 Implement JSON request parser in `src/routes.js` — parse `application/json` request bodies, return `{ success: false, error: "..." }` on malformed input
- [x] T007 Implement static file serving in `src/server.js` — serve `src/ui/index.html` on `GET /`, serve `src/ui/style.css` on `GET /style.css`, set correct `Content-Type` headers
- [x] T008 Implement shared error handler in `src/routes.js` — catch filesystem/CLI errors, return appropriate HTTP status codes (400, 404, 500) with JSON error bodies
- [x] T009 Implement config read/write helpers in `src/routes.js` — read `agent.config.json` from project root, validate required fields (objective, validationScript, maxRetries, model), write updated config

**Checkpoint**: Foundation ready — server starts, serves static files, handles API routing, reads/writes config

---

## Phase 3: User Story 1 - Configure and Run Agent Job (Priority: P1) 🎯 MVP

**Goal**: User can configure an agent job via web form, save config, start a run, and see real-time progress with attempt summaries

**Independent Test**: Configure a simple job (hello-world objective), run it, verify progress updates and attempt summaries display correctly in the browser

### Implementation for User Story 1

- [x] T010 [P] [US1] Create `GET /api/config` handler in `src/routes.js` — read and return `agent.config.json` contents
- [x] T011 [P] [US1] Create `POST /api/config` handler in `src/routes.js` — validate and save config to `agent.config.json`, return `{ success: true }` or `{ success: false, error: "..." }`
- [x] T012 [P] [US1] Create `GET /api/models` handler in `src/routes.js` — spawn `opencode models`, parse output, return `{ models: [...] }`
- [x] T013 [US1] Create `POST /api/run` handler in `src/routes.js` — validate config, spawn `node src/index.js` as detached child process, return `{ success: true, jobDir, pid }`
- [x] T014 [US1] Create `GET /api/progress` handler in `src/routes.js` — scan `runs/` for latest run, read `run-status.json`, return current progress with attempts array
- [x] T015 [US1] Create `src/ui/index.html` — retro 2000s-style web page with HTML table layout: config form (objective, model dropdown, validationScript, maxRetries, thinking toggle, variant), Save Config button, Run Agent button, progress display section, run history section
- [x] T016 [US1] Create `src/ui/style.css` — retro stylesheet with table borders, system fonts (Times New Roman, Arial, Courier), bright background colors, visible cell borders, minimal modern CSS
- [x] T017 [US1] Add JavaScript to `src/ui/index.html` — form data binding (load config on page load via `GET /api/config`), model dropdown population (via `GET /api/models`), Save Config (via `POST /api/config`), Run Agent (via `POST /api/run`), progress polling every 2 seconds (via `GET /api/progress`)
- [x] T018 [US1] Add progress display logic in `src/ui/index.html` — render attempt summaries (attempt number, status badge, duration, shortPlan, validation result), show running indicator, display final result summary when job completes

**Checkpoint**: User can configure, save, run, and watch progress of an agent job entirely via the web UI

---

## Phase 4: User Story 2 - Edit Existing Configuration (Priority: P2)

**Goal**: User can load a previously saved `agent.config.json`, modify fields, and run the updated job

**Independent Test**: Load an existing config, change the model field, save, run, verify the new model is used

### Implementation for User Story 2

- [x] T019 [US2] Add "Load Config" button to `src/ui/index.html` — triggers re-fetch of `GET /api/config` and repopulates all form fields (already implemented in T017, ensure it handles reload after config changes)
- [x] T020 [US2] Add file browser/input for `agent.config.json` path in `src/ui/index.html` — allow user to specify an alternate config file path, load it via a new `GET /api/config?path=...` handler
- [x] T021 [US2] Add `GET /api/config?path=...` handler in `src/routes.js` — read config from specified absolute or relative path, return contents or error
- [x] T022 [US2] Add `POST /api/config?path=...` handler in `src/routes.js` — save config to specified path, return success or error

**Checkpoint**: User can load, edit, and save configurations from arbitrary file paths

---

## Phase 5: User Story 3 - Monitor Running Job Progress (Priority: P3)

**Goal**: User can watch live progress including plan summaries, validation output, and streaming logs from agent execution

**Independent Test**: Run a multi-retry job, verify each attempt's plan summary, validation output, and streaming logs appear in the interface in real time

### Implementation for User Story 3

- [x] T023 [US3] Create `GET /api/runs` handler in `src/routes.js` — scan `runs/` directory, read each run's `result.json` and `run-status.json`, return sorted list of run summaries
- [x] T024 [US3] Create `GET /api/runs/:timestamp/result` handler in `src/routes.js` — return full `result.json` for a specific run
- [x] T025 [US3] Create `GET /api/runs/:timestamp/attempts/:num/output` handler in `src/routes.js` — return `output.txt` contents for a specific attempt as plain text
- [x] T026 [US3] Create `GET /api/runs/:timestamp/attempts/:num/validation` handler in `src/routes.js` — return `validation.json` for a specific attempt
- [x] T027 [US3] Add run history table to `src/ui/index.html` — list all runs with timestamp, objective, model, pass/fail status, attempts used, duration; clickable rows expand to show attempt details
- [x] T028 [US3] Add attempt detail view to `src/ui/index.html` — collapsible sections per attempt showing shortPlan, validation stdout/stderr, and a "View Full Output" link that fetches and displays `output.txt` in a scrollable `<pre>` block
- [x] T029 [US3] Add auto-refresh to run history in `src/ui/index.html` — poll `GET /api/runs` every 5 seconds when a job is running, update run status in place without full page reload

**Checkpoint**: All user stories are independently functional — full configure-run-monitor-review cycle works via web UI

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Improvements that affect multiple user stories

- [x] T030 [P] Add `Content-Security-Policy` and basic security headers in `src/server.js` for static file responses
- [x] T031 [P] Add `README.md` section documenting the web UI (start command, port config, browser URL)
- [x] T032 Add graceful shutdown handler in `src/server.js` — catch SIGINT/SIGTERM, close server, log message
- [x] T033 Add loading states and error toasts in `src/ui/index.html` — show "Saving...", "Running...", "Error: ..." feedback for all API interactions
- [ ] T034 Run quickstart.md validation — start server, open browser, configure and run a simple job, verify end-to-end flow

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion — BLOCKS all user stories
- **User Stories (Phase 3+)**: All depend on Foundational phase completion
  - User stories can proceed sequentially in priority order (P1 → P2 → P3)
  - US2 and US3 have no dependency on each other (both depend only on US1's infrastructure)
- **Polish (Phase 6)**: Depends on all desired user stories being complete

### User Story Dependencies

- **User Story 1 (P1)**: Can start after Foundational (Phase 2) — No dependencies on other stories
- **User Story 2 (P2)**: Can start after Foundational (Phase 2) — Builds on US1's config form and API handlers
- **User Story 3 (P3)**: Can start after Foundational (Phase 2) — Builds on US1's progress polling, adds run history and detail views

### Within Each User Story

- API handlers before UI components that consume them
- Models/data structures before route handlers
- Core implementation before integration
- Story complete before moving to next priority

### Parallel Opportunities

- All Setup tasks (T001–T004) are marked [P] and can run in parallel
- All Foundational tasks (T005–T009) can run in parallel except T005 (server) which T006–T009 depend on
- Within US1: T010–T014 (API handlers) can run in parallel; T015–T016 (HTML/CSS) can run in parallel; T017–T018 (JS logic) depends on T010–T016
- Within US3: T023–T026 (API handlers) can run in parallel; T027–T029 (UI components) can run in parallel after handlers

---

## Parallel Example: User Story 1

```bash
# Launch all API handlers for US1 together:
Task: "Create GET /api/config handler in src/routes.js"
Task: "Create POST /api/config handler in src/routes.js"
Task: "Create GET /api/models handler in src/routes.js"
Task: "Create POST /api/run handler in src/routes.js"
Task: "Create GET /api/progress handler in src/routes.js"

# Launch HTML and CSS together:
Task: "Create src/ui/index.html — retro web page"
Task: "Create src/ui/style.css — retro stylesheet"

# After handlers + assets complete, add JavaScript logic:
Task: "Add form binding, save, run, and polling JS to index.html"
Task: "Add progress display logic to index.html"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL — blocks all stories)
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: Open browser, configure a job, run it, watch progress
5. Deploy/demo if ready

### Incremental Delivery

1. Complete Setup + Foundational → Server running, API routing works
2. Add User Story 1 → Configure, run, monitor via web UI (MVP!)
3. Add User Story 2 → Load/edit configs from arbitrary paths
4. Add User Story 3 → Run history, attempt details, streaming logs
5. Each story adds value without breaking previous stories

### Parallel Team Strategy

With multiple developers:

1. Team completes Setup + Foundational together
2. Once Foundational is done:
   - Developer A: User Story 1 (core flow)
   - Developer B: User Story 2 (config loading)
   - Developer C: User Story 3 (run history)
3. Stories complete and integrate independently

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to specific user story for traceability
- Each user story should be independently completable and testable
- Commit after each task or logical group
- Stop at any checkpoint to validate story independently
- Zero npm dependencies — all code uses only Node.js built-in modules
- CLI (`node src/index.js`) remains unchanged throughout
