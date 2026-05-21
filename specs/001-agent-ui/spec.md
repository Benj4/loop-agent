# Feature Specification: Agent User Interface

**Feature Branch**: `001-agent-ui`

**Created**: 2026-05-21

**Status**: Draft

**Input**: User description: "need develop a user interface, keep the cli first behavior, need configure the agent.config and the validate script, then run and show the progress and attempt summary"

**Refinement**: "use a simple web interface, with old 2000 look and feel, dont use database only the existing folders and json files"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Configure and Run Agent Job (Priority: P1)

A user opens the interface, configures an agent job by setting the objective, selecting a model, defining the validation script, and setting retry limits. The user then starts the job and watches real-time progress as attempts are made, with each attempt's outcome summarized on screen.

**Why this priority**: This is the core workflow — without it, the interface provides no value over the existing CLI. It must work reliably as the primary use case.

**Independent Test**: Can be fully tested by configuring a simple job (e.g., hello-world objective), running it, and verifying that progress updates and attempt summaries are displayed correctly. Delivers a complete end-to-end agent orchestration experience.

**Acceptance Scenarios**:

1. **Given** the user has opened the interface, **When** they fill in the objective, model, validation script, and max retries, **Then** the configuration is saved and the run button becomes enabled.
2. **Given** a valid configuration exists, **When** the user clicks run, **Then** the job starts and real-time progress is shown for each attempt (attempt number, status, duration).
3. **Given** a job is running, **When** an attempt completes, **Then** the attempt summary (pass/fail, validation output, duration) is displayed and the next attempt begins automatically if needed.
4. **Given** all retries are exhausted or a pass is achieved, **When** the job finishes, **Then** a final result summary is shown with total attempts, pass/fail status, and total duration.

---

### User Story 2 - Edit Existing Configuration (Priority: P2)

A user loads a previously saved `agent.config.json` file, modifies one or more fields (e.g., changes the model or adjusts max retries), and runs the updated job.

**Why this priority**: Users will iterate on configurations. Supporting load-edit-run reduces friction and encourages reuse of working configs.

**Independent Test**: Can be fully tested by loading an existing config file, changing the model field, running the job, and verifying the new model is used.

**Acceptance Scenarios**:

1. **Given** the user has an existing `agent.config.json` file, **When** they load it into the interface, **Then** all fields are populated with the saved values.
2. **Given** a configuration is loaded, **When** the user edits any field and saves, **Then** the updated configuration is persisted and ready to run.

---

### User Story 3 - Monitor Running Job Progress (Priority: P3)

A user starts a job and can watch live progress including the current plan summary for each attempt, validation output, and streaming logs from the agent execution.

**Why this priority**: Visibility into what the agent is doing builds trust and helps users debug failing jobs without digging into log files.

**Independent Test**: Can be fully tested by running a multi-retry job and verifying that each attempt's plan summary, validation output, and streaming logs appear in the interface in real time.

**Acceptance Scenarios**:

1. **Given** a job is running, **When** the agent generates a plan for the current attempt, **Then** the plan summary is displayed in the progress view.
2. **Given** a job is running, **When** validation output is produced, **Then** the stdout/stderr from the validation script is shown in the attempt summary.

---

### Edge Cases

- What happens when the validation script path is invalid or the script doesn't exist? The interface should show a clear error before starting the job.
- How does the system handle `opencode` not being available on PATH? The interface should detect this and show an actionable error message.
- What happens if the user closes the interface while a job is running? The underlying job should continue running (CLI-first behavior), and results should be available when the user reopens.
- How does the interface handle very long streaming output from the agent? Output should be scrollable and optionally collapsible.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST provide a form-based interface for configuring all fields in `agent.config.json` (objective, model, maxRetries, validationScript, and optional fields like thinking, variant, skipPermissions).
- **FR-002**: System MUST allow users to load an existing `agent.config.json` file and populate the configuration form with its values.
- **FR-003**: System MUST allow users to save the current configuration to an `agent.config.json` file.
- **FR-004**: System MUST provide a way to browse and select or enter a validation script path/command.
- **FR-005**: System MUST execute the agent job using the existing CLI backend (`node src/index.js`) when the user starts a run.
- **FR-006**: System MUST display real-time progress during job execution, including attempt number, attempt status (passed/failed/agentError), and duration.
- **FR-007**: System MUST display an attempt summary after each attempt completes, including the plan summary, validation result, and streaming output.
- **FR-008**: System MUST display a final result summary when the job completes, showing total attempts used, pass/fail status, and total duration.
- **FR-009**: System MUST preserve CLI-first behavior — all operations must remain available via the existing command-line interface without requiring the UI.
- **FR-010**: System MUST list available models (via `opencode models`) to help users select a valid model identifier.
- **FR-011**: System MUST validate configuration inputs before starting a job (e.g., objective is not empty, maxRetries is a positive integer, validationScript is provided).
- **FR-012**: System MUST handle errors gracefully and display user-friendly error messages for common failure scenarios (opencode not found, invalid config, script not found).

### Key Entities

- **Job Configuration**: Represents the full set of parameters for an agent run (objective, model, maxRetries, validationScript, optional thinking/variant/skipPermissions). Corresponds to `agent.config.json`.
- **Attempt**: A single execution of the agent within a job, with its own status, duration, plan summary, and validation result.
- **Run**: A collection of attempts for a single job execution, with an overall pass/fail status and total duration.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Users can configure and start an agent job in under 1 minute from opening the interface.
- **SC-002**: 95% of job progress updates appear in the interface within 2 seconds of the underlying CLI producing output.
- **SC-003**: Users can successfully complete a full configure-run-review cycle without consulting documentation on their first attempt.
- **SC-004**: All existing CLI functionality remains fully operational and unchanged after the UI is added.

## Assumptions

- Users have `opencode` installed and available on their system PATH.
- The existing CLI (`node src/index.js`) remains the single source of truth for job execution; the UI acts as a frontend layer.
- Target users are developers familiar with the loop-agent concept and agent orchestration workflows.
- The UI will be a simple web application served from the same machine as the CLI.
- The web interface will use a retro 2000s aesthetic (basic HTML tables, simple CSS, no modern frameworks).
- No database will be used — all data is read from and written to existing JSON files and folder structures.
- Node.js 18+ is available on the user's system.
- The UI does not replace or modify the existing `runs/` directory structure or output format.
