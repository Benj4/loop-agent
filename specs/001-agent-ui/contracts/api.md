# Web UI API Contracts

## Overview

The web UI server exposes a simple JSON API for configuration management, job execution, and progress monitoring. All responses are JSON. All endpoints are served under the `/api` prefix. Static files (HTML, CSS) are served from the root.

## Endpoints

### GET `/`

Serves the main web interface (`index.html`).

**Response**: `text/html` — The retro-styled web page.

---

### GET `/api/config`

Returns the current `agent.config.json` contents.

**Response**: `200 OK`
```json
{
  "objective": "...",
  "validationScript": "...",
  "maxRetries": 10,
  "model": "...",
  "thinking": true,
  "skipPermissions": false
}
```

---

### POST `/api/config`

Saves the current configuration to `agent.config.json`.

**Request body**:
```json
{
  "objective": "...",
  "validationScript": "...",
  "maxRetries": 10,
  "model": "...",
  "thinking": true,
  "skipPermissions": false
}
```

**Response**: `200 OK`
```json
{ "success": true }
```

**Error**: `400 Bad Request` if validation fails
```json
{ "success": false, "error": "Missing required field: objective" }
```

---

### GET `/api/models`

Returns available model identifiers (runs `opencode models` and parses output).

**Response**: `200 OK`
```json
{
  "models": ["github-copilot/gpt-4.1", "github-copilot/claude-3.5-sonnet", "ollama/gemma4"]
}
```

---

### POST `/api/run`

Starts a new agent job using the current configuration.

**Request body**: (optional — uses current config if empty)
```json
{ "config": { /* same as POST /api/config */ } }
```

**Response**: `200 OK`
```json
{
  "success": true,
  "jobDir": "/path/to/runs/2026-05-21_14-30-00",
  "pid": 12345
}
```

**Error**: `400 Bad Request` if config invalid
```json
{ "success": false, "error": "maxRetries must be a positive integer" }
```

**Error**: `500 Internal Server Error` if CLI cannot start
```json
{ "success": false, "error": "opencode not found on PATH" }
```

---

### GET `/api/progress`

Returns the current progress of the most recent running job, or the latest job if none is running.

**Query parameters**:
- `jobDir` (optional) — specific run folder path. If omitted, returns the latest run.

**Response**: `200 OK`
```json
{
  "running": true,
  "run": {
    "objective": "...",
    "model": "...",
    "startedAt": "2026-05-21T14:30:00.000Z",
    "attemptsUsed": 2,
    "latestStatus": "failed"
  },
  "attempts": [
    {
      "attemptNumber": 1,
      "status": "failed",
      "durationSeconds": 45.2,
      "shortPlan": "Implement picktwo using sort and slice...",
      "validation": { "passed": false, "exitCode": 1, "stdout": "", "stderr": "" }
    },
    {
      "attemptNumber": 2,
      "status": "passed",
      "durationSeconds": 32.1,
      "shortPlan": "Use a greedy algorithm approach...",
      "validation": { "passed": true, "exitCode": 0, "stdout": "OK", "stderr": "" }
    }
  ]
}
```

---

### GET `/api/runs`

Returns a list of all runs, sorted by timestamp (newest first).

**Response**: `200 OK`
```json
{
  "runs": [
    {
      "jobDir": "/path/to/runs/2026-05-21_14-30-00",
      "timestamp": "2026-05-21_14-30-00",
      "objective": "...",
      "model": "...",
      "passed": true,
      "attemptsUsed": 2,
      "durationSeconds": 77.3
    }
  ]
}
```

---

### GET `/api/runs/:timestamp/result`

Returns the full result for a specific run.

**Response**: `200 OK` — contents of `result.json`
```json
{
  "passed": true,
  "attempt": 2,
  "attemptsUsed": 2,
  "totalAttempts": 10,
  "jobDir": "/path/to/runs/2026-05-21_14-30-00",
  "finishedAt": "2026-05-21T14:31:17.000Z",
  "durationSeconds": 77.3
}
```

---

### GET `/api/runs/:timestamp/attempts/:num/output`

Returns the streaming output text for a specific attempt.

**Response**: `200 OK`
```
text/plain — contents of output.txt
```

---

### GET `/api/runs/:timestamp/attempts/:num/validation`

Returns the validation result for a specific attempt.

**Response**: `200 OK` — contents of `validation.json`

## Error Responses

All error responses follow this format:
```json
{ "success": false, "error": "Human-readable error message" }
```

HTTP status codes:
- `400` — Invalid request or configuration
- `404` — Resource not found (run, attempt, file)
- `500` — Internal server error (CLI failure, file system error)
