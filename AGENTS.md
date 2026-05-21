# loop-agent — Agent Instructions

See [README.md](README.md) for user-facing docs and [PLAN.md](PLAN.md) for architecture decisions.

## Project Summary

Zero-dependency Node.js orchestrator that drives the `opencode` CLI in a retry loop.  
**Hard constraint: no npm dependencies.** Only `node:fs`, `node:fs/promises`, `node:child_process`, `node:path` are allowed.  
Requires Node 18+ and `opencode` on `PATH`.

## Running

```bash
node src/index.js          # run with current agent.config.json
opencode models            # list available model identifiers
```

No install step needed.

## Architecture

| File | Responsibility |
|------|----------------|
| [src/index.js](src/index.js) | Reads/validates config, creates job dir, drives retry loop, writes `result.json` |
| [src/runner.js](src/runner.js) | Single attempt: builds prompt, spawns `opencode`, streams output, runs validation |
| [src/storage.js](src/storage.js) | Creates timestamped `runs/` dirs, writes all JSON artifacts, manages per-run status file |
| [agent.config.json](agent.config.json) | User-editable job config (objective, model, maxRetries, validationScript, optional thinking/variant controls) |
| [scripts/](scripts/) | Example validation scripts for various objectives (see below) |
| [examples/](examples/) | Example agent configs with different model/variant combinations |

## Key Conventions

- **Log prefix:** All console output uses `[loop-agent]` prefix.
- **Attempt dirs:** Zero-padded three digits — `attempt-001`, `attempt-002`, …
- **Timestamp format:** `YYYY-MM-DD_HH-MM-SS` (filesystem-safe).
- **Collision handling:** `storage.createJobDir()` appends `-01`, `-02` suffixes if timestamp already exists.
- **Prompt delivery:** The full prompt is written to `prompt.md` and passed via `--file`. Never inline as a CLI string (avoids Windows shell-quoting bugs).
- **opencode spawned with `shell: true`** and `cwd` set to the attempt directory.

## Example Validation Scripts

The `scripts/` directory contains ready-to-use validation scripts you can reference or adapt:

| Script | Objective | Exit Code 2 |
|--------|-----------|-------------|
| [`scripts/validate-hello.sh`](scripts/validate-hello.sh) | Hello-world function (bash) | No |
| [`scripts/validate.js`](scripts/validate.js) | Hello-world function (Node.js) | No |
| [`scripts/validate_random.js`](scripts/validate_random.js) | `picktwo` number selection | Yes — uses exit 2 for missing file / parse errors |

## Writing Validation Scripts

Validation scripts run from the **project root** with two env vars injected:

| Variable | Value |
|----------|-------|
| `LOOP_AGENT_JOB_DIR` | Absolute path to the timestamped run folder |
| `LOOP_AGENT_ATTEMPT_DIR` | Absolute path to the current attempt folder |

**Exit codes determine the validation result:**

| Exit Code | Behavior |
|-----------|----------|
| `0` | ✅ **Pass** — Validation succeeded, finish this attempt and exit. |
| `1` (or any non-0, non-2) | ❌ **Fail attempt** — Validation failed. The current attempt is considered failed. loop-agent will start a new attempt with a fresh copy of the code and a revised plan. |
| `2` | 🔄 **Continue attempt** — Validation failed, is ideal when the validation script cannot fully validate the attempt due to coding errors, missing files, or incomplete implementation—but the overall structure is sound enough to continue fixing within the same attempt. The error is sent as context to help resolve it. |

**Example: Exit code 2 use case**
```bash
#!/bin/bash
# Validate that the implementation meets the goal
if ./test-goal.sh; then
  exit 0  # pass
elif ./check-structure.sh; then
  # Code structure is good, just needs fixing
  exit 2  # continue attempt, don't start new one
else
  # Fundamental issue, start fresh
  exit 1  # fail attempt
fi
```

## Example Configs

The [`examples/`](examples/) directory contains ready-to-use config files for different models/objectives:

| Config | Model | Objective | Notes |
|--------|-------|-----------|-------|
| [`agent.config-picktwo-gpt.json`](examples/agent.config-picktwo-gpt.json) | `github-copilot/gpt-4.1` | `picktwo` function | No thinking |
| [`agent.config-picktwo-ollama.json`](examples/agent.config-picktwo-ollama.json) | `ollama/gemma4` | `picktwo` function | With thinking |

Swap them into the project root as `agent.config.json` or copy fields as needed.

## agent.config.json Schema

```jsonc
{
  "objective": "string (required)",
  "validationScript": "shell command (required)",
  "maxRetries": "integer ≥ 1 (required)",
  "model": "string — use 'opencode models' to list (required)",
  "variant": "string (optional) — forwarded to --variant",
  "thinking": "boolean (optional) — when true, adds --thinking",
  "skipPermissions": false  // optional; adds --dangerously-skip-permissions
}
```

## Runs Output Structure

Each run folder is **self-contained** — the root `agent.config.json` and `scripts/` are copied in so the run never depends on files at the project root:

```
runs/
  2026-05-02_14-30-00/
    agent.config.json   ← copy of the active config at run start
    scripts/            ← copy of scripts/ so validation runs locally
    attempt-001/
      prompt.md         ← built by runner, passed to opencode via --file
      plan.md           ← written by the agent before doing any work
      output.txt        ← live-streamed stdout+stderr from opencode
      validation.json   ← { passed, exitCode, stdout, stderr, timestamp }
    run-status.json     ← updated after every attempt, see below
    result.json         ← { passed, attemptsUsed, totalAttempts, durationSeconds, … }
```

### Per-Run Status File: `run-status.json`

Each run folder contains a `run-status.json` file, updated after every attempt. This file accumulates a full history of all attempts, including:

- Run metadata: objective, model, validationScript, maxRetries, startedAt, jobDir
- `attempts[]`: array of objects, one per attempt, each with:
  - attemptNumber
  - status: 'passed', 'failed', or 'agentError'
  - startedAt, finishedAt, durationSeconds
  - attemptDir
  - shortPlan: summary of the plan for this attempt, summarized by AI
  - validation: { passed, exitCode, stdout, stderr, timestamp }
- updatedAt: last update timestamp
- attemptsUsed: number of attempts so far
- latestStatus: status of the most recent attempt

This file is always updated before any early exit, so it is guaranteed to reflect all attempts, even on error or crash. It is additive to the existing per-attempt `validation.json` and final `result.json`.

## Common Pitfalls

- **`opencode` not on PATH** → runner catches `ENOENT` and logs to `output.txt`; `agentError: true` is returned but the loop still saves `result.json` cleanly.
- **Windows shell quoting** → always write prompts to a file and use `--file`; never embed multi-line strings as CLI arguments.
- **Validation script path** → `validationScript` is run as a shell command from the run folder (`runs/{timestamp}/`), not the attempt dir. The validation scripts are copied into the run folder, so relative paths like `node scripts/validate.js` work as-is.

<!-- SPECKIT START -->
For additional context about technologies to be used, project structure,
shell commands, and other important information, read the current plan
at specs/001-agent-ui/plan.md
<!-- SPECKIT END -->
