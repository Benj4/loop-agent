# Quickstart: Agent Web UI

## Prerequisites

- Node.js 18+ installed
- `opencode` installed and available on PATH
- Existing loop-agent project with `agent.config.json`

## Starting the Web Server

```bash
# Default port (8080)
node src/server.js

# Custom port
node src/server.js --port 3000

# Or via environment variable
LOOP_AGENT_UI_PORT=3000 node src/server.js
```

## Using the Web Interface

1. **Open the interface**: Navigate to `http://localhost:8080` in your browser.

2. **Configure a job**:
   - Fill in the **Objective** field with your goal
   - Select or enter a **Model** identifier
   - Enter the **Validation Script** command (e.g., `node scripts/validate.js`)
   - Set **Max Retries** (positive integer)
   - Optionally toggle **Thinking** mode or enter a **Variant**
   - Click **Save Config** to persist to `agent.config.json`

3. **Run the job**:
   - Click **Run Agent** to start execution
   - The page will show real-time progress with attempt summaries
   - Progress updates automatically every 2 seconds

4. **View run history**:
   - The **Run History** section lists all previous runs
   - Click on a run to see detailed attempt summaries
   - Click on an attempt to view the full output log

5. **CLI remains available**:
   - All functionality is still accessible via `node src/index.js`
   - The web UI and CLI share the same configuration and run data

## File Structure

```
src/
├── index.js      # CLI entry point (unchanged)
├── runner.js     # Runner logic (unchanged)
├── storage.js    # Storage logic (unchanged)
├── server.js     # Web server entry point
├── routes.js     # API route handlers
└── ui/
    ├── index.html  # Main web page (2000s style)
    └── style.css   # Retro stylesheet
```

## Troubleshooting

- **"opencode not found"**: Ensure `opencode` is on your PATH. Run `opencode models` in a terminal to verify.
- **Port already in use**: Use `--port` to specify a different port, or kill the process using port 8080.
- **Configuration not saving**: Check that `agent.config.json` is writable in the project directory.
- **Progress not updating**: The page polls every 2 seconds. Check browser console for errors.
