# Loop-Agent Implementation TODO

## Setup & Configuration
- [x] Initialize `package.json` (zero external dependencies, only Node built-ins)
- [x] Create `agent.config.json` template with example objective
- [x] Create `.gitignore` (exclude `runs/`, `data.sqlite3`, `node_modules/`)

## Core Modules

### `src/storage.js` - Directory & File Management
- [x] Implement `createJobDir()` — creates `runs/{timestamp}/` folder, returns path
- [x] Implement `createAttemptDir(jobDir, n)` — creates `attempt-{n:03d}/`, returns object with paths
  - [x] Return `{ planPath, outputPath, validationPath }`
- [x] Implement `saveValidation(path, data)` — writes validation result JSON
- [x] Implement `saveResult(jobDir, data)` — writes final `result.json`
- [x] Implement `readJsonFile(path)` — safe JSON read (returns null if missing/invalid)

### `src/runner.js` - Orchestrate Single Attempt
- [x] Implement `runAttempt(config, jobDir, attemptNumber, prevAttemptDir)`
  - [x] Call `storage.createAttemptDir()` to set up attempt folder
  - [x] Build prompt string
    - [x] First attempt prompt (includes plan.md instruction)
    - [x] Retry prompt (references previous plan.md and validation.json)
  - [x] Spawn `opencode run` with correct flags
    - [x] Include `--format json`
    - [x] Include `--model` from config
    - [x] Include `--dangerously-skip-permissions` if `config.skipPermissions === true`
    - [x] Pass `--file` arguments for retry context (previous plan + validation)
  - [x] Stream stdout/stderr to `output.txt` in real-time
  - [x] Await process exit, capture exit code
  - [x] Spawn validation script, capture exit code + stdout + stderr
  - [x] Save `validation.json` with result
  - [x] Return `{ passed: boolean, agentError: boolean }`

### `src/index.js` - Main Orchestrator Loop
- [x] Load and validate `agent.config.json`
  - [x] Check required fields: `objective`, `validationScript`, `maxRetries`, `model`
  - [x] Validate `maxRetries` is positive integer
- [x] Create job directory via `storage.createJobDir()`
- [x] Implement retry loop
  - [x] For attempt 1 to maxRetries:
    - [x] Call `runner.runAttempt()`
    - [x] If `passed === true` → save result.json with success, exit 0
    - [x] If `passed === false` and retries remain → log context, continue
    - [x] If `passed === false` and no retries → save result.json with failure, exit 1
- [x] Print clear progress messages to console
  - [x] Log start of orchestration (objective, max retries)
  - [x] Log each attempt result
  - [x] Log final result (success/failure, attempts used, duration)

## Testing & Validation

### Manual Testing
- [x] Create simple test objective in `agent.config.json`
- [x] Create test `validate.sh` script (simple pass/fail validation)
- [x] Create cross-platform `scripts/validate.js` (used by default config)
- [x] Run `node src/index.js` and verify:
  - [x] `runs/` directory created with timestamp
  - [x] `attempt-001/` folder has `plan.md`, `output.txt`, `validation.json`
  - [x] `result.json` is written correctly
  - [x] Retry logic works (if validation fails)

### Edge Cases
- [x] Handle missing `agent.config.json` gracefully
- [x] Handle validation script not found (error event → exit 127, recorded in validation.json)
- [x] Handle `opencode run` command not available (error event → agentError=true, logged to output.txt)
- [x] Handle process crashes mid-execution (stdout streamed live to output.txt; nothing lost)
- [x] Handle concurrent runs (different timestamps avoid collision)

## Documentation
- [ ] Add README with quick-start example
- [ ] Document `agent.config.json` all available fields
- [ ] Document output format in `result.json`
- [ ] Add example `.sh` validation scripts

## Deployment & Polish
- [ ] Add shebang to `src/index.js` for direct execution
- [ ] Test on both Unix/Linux and Windows (path handling)
- [ ] Verify zero external dependencies
- [ ] Final integration test with real `opencode` agent


ir pasando a la nueva iteracion un resumen de todas las estrategias anteriores, y no solo el ultimo intento.