# Research: Agent User Interface

## Decision: HTTP Server Approach

**Rationale**: Use Node.js built-in `node:http` module to serve a simple web interface. This requires zero npm dependencies, aligns with the constitution's zero-dependency principle, and is sufficient for a single-user local tool. No framework (Express, Fastify, etc.) is needed.

**Alternatives considered**:
- Express.js — rejected due to npm dependency requirement
- Static file server with separate CLI watcher — rejected due to complexity and cross-process communication overhead
- Electron desktop app — rejected as overkill and adds significant dependencies

## Decision: Real-Time Progress via HTTP Polling

**Rationale**: The web UI will poll the server every 1-2 seconds for progress updates by reading the `run-status.json` file. This is simple, reliable, and avoids the complexity of WebSockets or Server-Sent Events. Given the retro 2000s aesthetic goal, polling aligns well with the era's typical patterns.

**Alternatives considered**:
- Server-Sent Events (SSE) — rejected as more complex and inconsistent with 2000s aesthetic
- WebSockets — rejected as overkill and inconsistent with aesthetic
- Long polling — rejected as unnecessary complexity

## Decision: Retro 2000s Aesthetic

**Rationale**: Use basic HTML tables for layout, inline or simple external CSS, system fonts (Times New Roman, Arial, Courier), bright colors, visible table borders, and minimal JavaScript. This matches the user's explicit request and keeps the frontend simple.

**Key visual elements**:
- Table-based layout (not CSS grid/flexbox)
- Visible borders (`border="1"` on tables)
- System fonts (Times New Roman, Arial)
- Bright background colors (light blue, light yellow sections)
- `<marquee>` or blinking text for status (optional, for authenticity)
- Minimal JavaScript — only for polling progress and form submission via `fetch`

## Decision: CLI Process Spawning from Web Server

**Rationale**: When the user clicks "Run" in the web UI, the server spawns `node src/index.js` as a child process using `node:child_process`. The server reads `run-status.json` periodically to track progress. This keeps the CLI as the single source of truth for execution logic.

**Alternatives considered**:
- Re-implementing the runner logic in the server — rejected as it would duplicate code and violate the CLI-first principle
- Using the existing `src/index.js` as a library — rejected as it's designed as a standalone CLI, not a module

## Decision: Configuration File Handling

**Rationale**: The web UI reads and writes `agent.config.json` directly using `node:fs`. The same file is used by both the CLI and the web UI. No separate configuration storage is needed.

## Decision: Runs History Display

**Rationale**: The web UI lists runs by scanning the `runs/` directory, reading each run's `result.json` and `run-status.json` for summary data. This requires no database and leverages the existing self-contained run structure.

## Decision: Port Configuration

**Rationale**: The web server listens on port 8080 by default, configurable via an environment variable (`LOOP_AGENT_UI_PORT`) or a command-line argument (`--port`). This avoids conflicts with common development servers.
