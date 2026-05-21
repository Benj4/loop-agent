<!--
SYNC IMPACT REPORT
==================
Version change: (none) → 1.0.0
Bump type: Initial constitution (no prior version)

Modified principles: N/A (initial)

Added sections:
  - Core Principles (5 principles)
  - Technology Constraints
  - Development Workflow
  - Governance

Removed sections: N/A

Templates requiring updates:
  - .specify/templates/plan-template.md ✅ aligned (Constitution Check section generic)
  - .specify/templates/spec-template.md ✅ aligned (no constitution-specific refs)
  - .specify/templates/tasks-template.md ✅ aligned (no constitution-specific refs)
  - .specify/templates/commands/*.md — N/A (no command files present)

Follow-up TODOs: None
-->

# loop-agent Constitution

## Core Principles

### I. Zero-Dependency (NON-NEGOTIABLE)

No external npm packages are permitted. All code MUST use only Node.js built-in
modules (`node:fs`, `node:fs/promises`, `node:child_process`, `node:path`,
`node:os`, etc.).

- No `package.json` dependencies section with third-party entries.
- No `require()` or `import` of non-built-in modules.
- Rationale: Eliminates supply-chain risk, keeps the tool lightweight, and
  ensures it runs anywhere Node 18+ is available without `npm install`.

### II. CLI-First Interface

All functionality MUST be accessible via the command line. The tool is invoked
as `node src/index.js` with configuration supplied through `agent.config.json`.

- Configuration is file-based (JSON), not CLI flags, to avoid shell-quoting
  issues on Windows.
- Prompts are always delivered via `--file` (written to `prompt.md`), never
  inline as CLI arguments.
- All output uses the `[loop-agent]` log prefix for easy filtering.
- Rationale: Cross-platform reliability and consistent user experience.

### III. Validation-Driven (NON-NEGOTIABLE)

Every objective MUST have a corresponding validation script. The retry loop
continues only while validation fails.

- Validation scripts receive `LOOP_AGENT_JOB_DIR` and `LOOP_AGENT_ATTEMPT_DIR`
  environment variables.
- Exit code `0` = pass, `1` = fail attempt (new attempt with fresh code),
  `2` = continue attempt (fix within same attempt context).
- Validation results are persisted in `validation.json` with
  `{ passed, exitCode, stdout, stderr, timestamp }`.
- Rationale: Automated, objective success criteria are essential for an
  orchestrator — no subjective judgment calls.

### IV. Self-Contained Runs

Every run folder is fully self-contained. It holds its own copy of the config,
scripts, and all artifacts. No run depends on files at the project root after
creation.

- Attempt dirs use zero-padded numbering: `attempt-001`, `attempt-002`, …
- Timestamps use `YYYY-MM-DD_HH-MM-SS` format (filesystem-safe).
- Collision handling appends `-01`, `-02` suffixes when timestamps collide.
- Each run produces `run-status.json` (updated per attempt) and `result.json`
  (final summary).
- Rationale: Reproducibility, auditability, and safe concurrent runs.

### V. Observability

All operations MUST produce structured, inspectable artifacts.

- Every `opencode` invocation streams output to `output.txt` in the attempt dir.
- `validation.json` captures pass/fail status with full stdout/stderr.
- `run-status.json` accumulates a complete attempt history including
  `shortPlan`, durations, and status per attempt.
- `result.json` provides a machine-readable final summary.
- Rationale: When AI agents fail, developers need full context to diagnose
  and improve objectives or validation scripts.

## Technology Constraints

- **Runtime**: Node.js 18+ (minimum). No transpilation step.
- **Language**: JavaScript (ES modules or CommonJS — match existing codebase).
- **Shell**: `opencode` spawned with `shell: true` and `cwd` set to the attempt
  directory.
- **Platform**: Must work on Linux, macOS, and Windows.
- **No npm install**: The tool runs directly from source after cloning.

## Development Workflow

- Configuration lives in `agent.config.json` at the project root. Example
  configs are provided in `examples/`.
- Validation scripts live in `scripts/` and are copied into each run folder.
- New features or changes should include example configs or validation scripts
  when applicable.
- The `opencode models` command lists available model identifiers for config.

## Governance

This constitution supersedes all other development practices for the
loop-agent project. Any change that violates a NON-NEGOTIABLE principle
requires a constitution amendment before merging.

- **Amendments**: Propose changes via PR. All principles must have explicit
  rationale. Backward-incompatible changes (principle removals, redefinitions)
  require a MAJOR version bump.
- **Versioning**: Semantic versioning — MAJOR.MINOR.PATCH.
  - MAJOR: Principle removal or redefinition.
  - MINOR: New principle or materially expanded guidance.
  - PATCH: Clarifications, wording, typo fixes.
- **Compliance**: All code reviews MUST verify adherence to these principles.
  Complexity that violates a principle must be justified in the PR description.

**Version**: 1.0.0 | **Ratified**: 2026-05-21 | **Last Amended**: 2026-05-21
