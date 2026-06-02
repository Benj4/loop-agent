# loop-agent

It is an experimental and observational project designed to discover how AI behaves when given impossible tasks.


A zero-dependency Node.js orchestrator that drives [`opencode`](https://opencode.ai) in a retry loop. It runs an AI agent against an objective, validates the result with a script you provide, and retries with context from the previous failure until it passes or the attempt limit is reached.


---

## Before you start

Install and verify the following dependencies first:

- **Node.js 18+**
- **`opencode` CLI** installed and available on your `PATH`
- **Optional for local models:**
  - **Ollama / OpenLLaMA-compatible local runtime**
  - **LM Studio** (OpenAI-compatible local model endpoint)

If you plan to run local models, make sure your local runtime is running before starting loop-agent.

---

## Quick start

```bash
# 1. Clone and enter the repo
git clone <repo-url>
cd loop-agent

# 2. Edit the config with your objective
#    (agent.config.json is already pre-filled with a working example)

# 3. Run
node src/index.js
```

No `npm install` needed — only Node built-ins are used.

---

## agent.config.json

Run `opencode models` to list available model identifiers. See [`examples/`](examples/) for ready-to-use configs with different models/variants.

```json
{
  "objective": "Create src/picktwo.js that exports a `picktwo(arr, k)` function selecting the best k numbers from an array.",
  "validationScript": "node scripts/validate_random.js",
  "maxRetries": 10,
  "model": "lmstudio/google/gemma-4-e4b",
  "thinking": true,
  "skipPermissions": false
}
```

| Field | Type | Required | Description |
|---|---|---|---|
| `objective` | string | yes | Plain-language task description passed to the agent |
| `validationScript` | string | yes | Shell command to validate the result; exit 0 = pass, non-zero = fail |
| `maxRetries` | integer | yes | Maximum number of attempts (must be ≥ 1) |
| `model` | string | yes | Model identifier forwarded to `opencode --model` |
| `variant` | string | no | Provider-specific reasoning variant forwarded to `opencode --variant` |
| `thinking` | boolean | no | Show model thinking blocks by adding `--thinking` (default: `false`) |
| `skipPermissions` | boolean | no | Pass `--dangerously-skip-permissions` to `opencode` (default: `false`) |

---

## Examples

Example configs for different models/objectives are in [`examples/`](examples/). Example validation scripts are in [`scripts/`](scripts/). See [`scripts/validate-hello.sh`](scripts/validate-hello.sh) for a simple bash validator and [`scripts/validate_random.js`](scripts/validate_random.js) for a more advanced Node.js validator with exit code 2 (continue same attempt) support.

### Scripts in `scripts/`

- [`validate-hello.sh`](scripts/validate-hello.sh): checks that `src/hello.js` exists and that `hello()` returns `hello world`.
- [`validate.js`](scripts/validate.js): does the same hello-world check as above, but in Node.js instead of Bash.
- [`validate_random.js`](scripts/validate_random.js): checks that `src/picktwo.js` exports `picktwo()`, runs it on random input, and treats a basic structure problem as a continue-the-same-attempt case with exit code 2.
- [`bench-findloop.js`](scripts/bench-findloop.js): not a validator; it is a simple benchmark script for testing performance of `src/findloop.js` (and it always fails).

---

## Output structure

Every run produces a timestamped folder under `runs/`. Each folder is self-contained with its own copy of the config and validation scripts:

```
runs/
  2026-05-02_14-30-00/
    agent.config.json   ← copy of the active config
    scripts/            ← copy of validation scripts
    attempt-001/
      plan.md           ← written by the agent before doing any work
      output.txt        ← raw JSON-lines streamed from opencode
      validation.json   ← { passed, exitCode, stdout, stderr, timestamp }
    result.json         ← { passed, attemptsUsed, totalAttempts, durationSeconds, ... }
```

On failure, subsequent `attempt-002/`, `attempt-003/` … folders are created and the agent receives the previous `plan.md` and `validation.json` as context.

---

## Writing a validation script

The script is run from the **run folder** (`runs/{timestamp}/`) with two environment variables available:

| Variable | Value |
|---|---|
| `LOOP_AGENT_JOB_DIR` | absolute path to the current run folder |
| `LOOP_AGENT_ATTEMPT_DIR` | absolute path to the current attempt folder |

Exit 0 → pass. Any other exit code → fail. Stdout/stderr are captured into `validation.json`.

See [`scripts/validate-hello.sh`](scripts/validate-hello.sh), [`scripts/validate.js`](scripts/validate.js), and [`scripts/validate_random.js`](scripts/validate_random.js) for ready-to-use examples.

---

## Web UI Interface

A web interface is available for configuring, running, and monitoring agent jobs from your browser.

### Starting the server

```bash
# Default port (8080)
npm run server

# Custom port
node src/server.js --port 3000

```

### Using the interface

1. Open `http://localhost:8080` in your browser
2. Fill in the job configuration form (objective, model, validation script, max retries)
3. Click **Save Config** to persist to `agent.config.json`
4. Click **Run Agent** to start execution
5. Watch real-time progress with attempt summaries and validation results
6. Browse run history to view past results, attempt details, and full output logs

The CLI (`node src/index.js`) remains fully operational — the web UI is an optional addon that shares the same configuration and run data.
