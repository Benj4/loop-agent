# Data Model: Agent User Interface

## Entities

The web UI does not introduce new data entities. It reads from and writes to the existing file-based data structures defined by the loop-agent orchestrator.

### Job Configuration (`agent.config.json`)

**Location**: Project root (read/write) and per-run folder (read-only copy).

**Fields**:
| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `objective` | string | Yes | The goal the agent should achieve |
| `validationScript` | string | Yes | Shell command to validate the result |
| `maxRetries` | integer | Yes | Maximum number of retry attempts (≥ 1) |
| `model` | string | Yes | Model identifier (e.g., `github-copilot/gpt-4.1`) |
| `thinking` | boolean | No | Whether to enable thinking mode |
| `variant` | string | No | Model variant identifier |
| `skipPermissions` | boolean | No | Whether to skip permission prompts |

**Validation rules**:
- `objective` must be a non-empty string
- `validationScript` must be a non-empty string
- `maxRetries` must be a positive integer
- `model` must be a non-empty string
- `thinking` must be boolean if present
- `variant` must be a string if present

### Run Status (`run-status.json`)

**Location**: Per-run folder (`runs/{timestamp}/run-status.json`).

**Fields**:
| Field | Type | Description |
|-------|------|-------------|
| `run.objective` | string | Job objective |
| `run.model` | string | Model used |
| `run.validationScript` | string | Validation command |
| `run.maxRetries` | integer | Max retries configured |
| `run.startedAt` | ISO timestamp | When the run started |
| `run.jobDir` | string | Absolute path to run folder |
| `attempts[]` | array | Per-attempt details (see Attempt entity) |
| `updatedAt` | ISO timestamp | Last update time |
| `attemptsUsed` | integer | Number of attempts so far |
| `latestStatus` | string | Status of most recent attempt |

### Attempt (embedded in `run-status.json`)

**Fields**:
| Field | Type | Description |
|-------|------|-------------|
| `attemptNumber` | integer | 1-based attempt number |
| `status` | string | `passed`, `failed`, or `agentError` |
| `startedAt` | ISO timestamp | Attempt start time |
| `finishedAt` | ISO timestamp | Attempt end time |
| `durationSeconds` | number | Duration in seconds |
| `attemptDir` | string | Path to attempt folder |
| `shortPlan` | string | AI-generated summary of the plan |
| `validation` | object | Validation result (see below) |

### Validation Result (embedded in Attempt)

**Fields**:
| Field | Type | Description |
|-------|------|-------------|
| `passed` | boolean | Whether validation passed |
| `exitCode` | integer | Validation script exit code |
| `stdout` | string | Validation script stdout |
| `stderr` | string | Validation script stderr |
| `timestamp` | ISO timestamp | When validation ran |

### Run Result (`result.json`)

**Location**: Per-run folder (`runs/{timestamp}/result.json`).

**Fields**:
| Field | Type | Description |
|-------|------|-------------|
| `passed` | boolean | Whether the overall run passed |
| `attempt` | integer | Final attempt number |
| `attemptsUsed` | integer | Number of attempts used |
| `totalAttempts` | integer | Total attempts configured |
| `jobDir` | string | Path to run folder |
| `finishedAt` | ISO timestamp | When the run finished |
| `durationSeconds` | number | Total duration in seconds |

## State Transitions

### Run Lifecycle

```
[Not Started] → [Running] → [Passed] or [Failed]
                         → [Agent Error]
```

- **Not Started**: Run folder exists but no attempts have been recorded
- **Running**: At least one attempt in progress (latest status is not terminal)
- **Passed**: Latest attempt status is `passed`
- **Failed**: All retries exhausted with no pass
- **Agent Error**: An attempt encountered an agent execution error

## Relationships

- One **Job Configuration** → Many **Runs** (over time)
- One **Run** → Many **Attempts**
- One **Attempt** → One **Validation Result**
- One **Run** → One **Run Result** (final summary)
