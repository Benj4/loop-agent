// API endpoints handled in this router:
//
// # Read current config (or alternate config with ?path=...)
// GET /api/config
//
// # Save/update config (supports ?path=...)
// POST /api/config
//
// # List available opencode models
// GET /api/models
//
// # Start a new loop-agent run
// POST /api/run
//
// # Get structured run progress (optional ?jobDir=...)
// GET /api/progress
//
// # List all historical runs
// GET /api/runs
//
// # Get final result for a specific run timestamp
// GET /api/runs/:timestamp/result
//
// # Get plain text output for a specific attempt
// GET /api/runs/:timestamp/attempts/:attemptNumber/output
//
// # Get validation JSON for a specific attempt
// GET /api/runs/:timestamp/attempts/:attemptNumber/validation
//
// # Debug snapshot for server/runs/process state
// GET /api/debug

const fs = require('node:fs');
const path = require('node:path');
const { execSync, spawn } = require('node:child_process');

function jsonResponse(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline';",
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
  });
  res.end(JSON.stringify(data));
}

function errorResponse(res, statusCode, message) {
  jsonResponse(res, statusCode, { success: false, error: message });
}

function readConfig(configPath) {
  const raw = fs.readFileSync(configPath, 'utf-8');
  return JSON.parse(raw);
}

function writeConfig(configPath, config) {
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n', 'utf-8');
}

function validateConfig(config) {
  if (!config.objective || typeof config.objective !== 'string' || config.objective.trim() === '') {
    return 'Missing or invalid required field: objective';
  }
  if (!config.validationScript || typeof config.validationScript !== 'string' || config.validationScript.trim() === '') {
    return 'Missing or invalid required field: validationScript';
  }
  if (!config.maxRetries || typeof config.maxRetries !== 'number' || !Number.isInteger(config.maxRetries) || config.maxRetries < 1) {
    return 'Missing or invalid required field: maxRetries (must be a positive integer)';
  }
  if (!config.model || typeof config.model !== 'string' || config.model.trim() === '') {
    return 'Missing or invalid required field: model';
  }
  if (config.thinking !== undefined && typeof config.thinking !== 'boolean') {
    return 'Invalid field: thinking must be a boolean';
  }
  if (config.variant !== undefined && typeof config.variant !== 'string') {
    return 'Invalid field: variant must be a string';
  }
  return null;
}

function getConfigPath(rootDir, url) {
  const altPath = url.searchParams.get('path');
  if (altPath) {
    if (path.isAbsolute(altPath)) {
      return altPath;
    }
    return path.resolve(rootDir, altPath);
  }
  return path.join(rootDir, 'agent.config.json');
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk.toString();
    });
    req.on('end', () => {
      if (!body) {
        resolve(null);
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch (err) {
        reject(new Error('Malformed JSON in request body'));
      }
    });
    req.on('error', reject);
  });
}

function getLatestRunDir(rootDir) {
  const runsDir = path.join(rootDir, 'runs');
  if (!fs.existsSync(runsDir)) {
    return null;
  }
  const entries = fs.readdirSync(runsDir, { withFileTypes: true });
  const dirs = entries
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
  if (dirs.length === 0) {
    return null;
  }
  return path.join(runsDir, dirs[dirs.length - 1]);
}

function getAllRuns(rootDir) {
  const runsDir = path.join(rootDir, 'runs');
  if (!fs.existsSync(runsDir)) {
    return [];
  }
  const entries = fs.readdirSync(runsDir, { withFileTypes: true });
  const dirs = entries
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort()
    .reverse();

  const runs = [];
  for (const dirName of dirs) {
    const runDir = path.join(runsDir, dirName);
    const resultPath = path.join(runDir, 'result.json');
    const statusPath = path.join(runDir, 'run-status.json');

    let result = null;
    let status = null;

    try {
      if (fs.existsSync(resultPath)) {
        result = JSON.parse(fs.readFileSync(resultPath, 'utf-8'));
      }
    } catch (_) {}

    try {
      if (fs.existsSync(statusPath)) {
        status = JSON.parse(fs.readFileSync(statusPath, 'utf-8'));
      }
    } catch (_) {}

    const summary = {
      jobDir: runDir,
      timestamp: dirName,
      objective: status?.run?.objective || result?.objective || 'Unknown',
      model: status?.run?.model || 'Unknown',
      passed: result?.passed ?? false,
      attemptsUsed: result?.attemptsUsed || status?.attemptsUsed || 0,
      durationSeconds: result?.durationSeconds || 0,
    };
    runs.push(summary);
  }
  return runs;
}

async function handleRequest(req, res, url, rootDir, opts = {}) {
  const pathname = url.pathname;
  const method = req.method;
  const debugLog = opts.debugLog || (() => {});
  const childProcesses = opts.childProcesses || [];
  const debug = opts.debug || false;

  try {
    if (pathname === '/api/config' && method === 'GET') {
      const configPath = getConfigPath(rootDir, url);
      debugLog(`GET /api/config path=${configPath}`);
      if (!fs.existsSync(configPath)) {
        debugLog(`Config file not found: ${configPath}`);
        errorResponse(res, 404, `Config file not found: ${configPath}`);
        return;
      }
      const config = readConfig(configPath);
      jsonResponse(res, 200, config);
      return;
    }

    if (pathname === '/api/config' && method === 'POST') {
      const body = await parseBody(req);
      if (!body) {
        errorResponse(res, 400, 'Request body is required');
        return;
      }
      const configPath = getConfigPath(rootDir, url);
      const validationError = validateConfig(body);
      if (validationError) {
        debugLog(`Config validation failed: ${validationError}`);
        errorResponse(res, 400, validationError);
        return;
      }
      writeConfig(configPath, body);
      debugLog(`Config saved to ${configPath} (model=${body.model})`);
      jsonResponse(res, 200, { success: true });
      return;
    }

    if (pathname === '/api/models' && method === 'GET') {
      try {
        debugLog('Running: opencode models');
        const output = execSync('opencode models', { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] });
        debugLog(`opencode models output (${output.length} chars)`);
        const lines = output
          .split('\n')
          .map((l) => l.trim())
          .filter((l) => l.length > 0 && !l.startsWith('Available') && !l.startsWith('---') && !l.startsWith('Use'));
        const models = lines.map((l) => {
          const parts = l.split(/\s+/);
          return parts[0];
        }).filter((m) => m.includes('/'));
        debugLog(`Parsed ${models.length} models`);
        jsonResponse(res, 200, { models });
      } catch (err) {
        debugLog(`opencode models failed: ${err.message}`);
        errorResponse(res, 500, `Failed to list models: ${err.message}`);
      }
      return;
    }

    if (pathname === '/api/run' && method === 'POST') {
      const body = await parseBody(req);
      const configPath = path.join(rootDir, 'agent.config.json');
      let config;
      try {
        config = readConfig(configPath);
      } catch (err) {
        debugLog(`Cannot read config: ${err.message}`);
        errorResponse(res, 400, 'Cannot read agent.config.json. Please configure first.');
        return;
      }
      if (body?.config) {
        const validationError = validateConfig(body.config);
        if (validationError) {
          debugLog(`Inline config validation failed: ${validationError}`);
          errorResponse(res, 400, validationError);
          return;
        }
        config = body.config;
        writeConfig(configPath, config);
        debugLog('Config updated from request body');
      } else {
        const validationError = validateConfig(config);
        if (validationError) {
          debugLog(`Stored config validation failed: ${validationError}`);
          errorResponse(res, 400, validationError);
          return;
        }
      }

      const cliPath = path.join(rootDir, 'src', 'index.js');
      debugLog(`Spawning: node ${cliPath} (cwd=${rootDir})`);
      debugLog(`  model=${config.model}, maxRetries=${config.maxRetries}`);
      debugLog(`  detached=true, stdio=['ignore','pipe','pipe']`);

      let cliStdout = '';
      let cliStderr = '';
      let cliExited = false;
      let cliExitCode = null;

      const child = spawn('node', [cliPath], {
        cwd: rootDir,
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env },
      });

      child.stdout.on('data', (data) => {
        const s = data.toString();
        cliStdout += s;
        process.stdout.write(s);
      });

      child.stderr.on('data', (data) => {
        const s = data.toString();
        cliStderr += s;
        process.stderr.write(s);
      });

      child.on('error', (err) => {
        cliStderr += `[loop-agent-ui] CLI spawn error: ${err.message}\n`;
        console.error(`[loop-agent-ui] CLI spawn error: ${err.message}`);
      });

      childProcesses.push({ pid: child.pid, startedAt: Date.now() });
      debugLog(`CLI started with PID ${child.pid} (tracked: ${childProcesses.length} processes)`);

      child.on('exit', (code) => {
        cliExited = true;
        cliExitCode = code;
        const idx = childProcesses.findIndex(c => c.pid === child.pid);
        if (idx !== -1) childProcesses.splice(idx, 1);
        debugLog(`CLI process ${child.pid} exited with code ${code}`);
      });
      child.unref();

      // Wait for the CLI to create the run directory (poll up to 5 seconds)
      let jobDir = null;
      const runsDir = path.join(rootDir, 'runs');
      const oldDirs = fs.existsSync(runsDir)
        ? fs.readdirSync(runsDir).filter(d => fs.statSync(path.join(runsDir, d)).isDirectory())
        : [];
      debugLog(`Existing run dirs before spawn: ${oldDirs.length}`);

      for (let i = 0; i < 20; i++) {
        await new Promise(r => setTimeout(r, 250));
        const newDir = getLatestRunDir(rootDir);
        if (newDir && (!oldDirs.length || path.basename(newDir) !== oldDirs[oldDirs.length - 1])) {
          jobDir = newDir;
          debugLog(`Run directory detected after ${(i + 1) * 250}ms: ${jobDir}`);
          // Write captured CLI output to the run directory so the UI can read it
          if (cliStdout || cliStderr) {
            try {
              const logLines = [];
              if (cliExited) logLines.push(`[exit code: ${cliExitCode}]`);
              if (cliStdout.trim()) logLines.push('', '--- STDOUT ---', cliStdout.trim());
              if (cliStderr.trim()) logLines.push('', '--- STDERR ---', cliStderr.trim());
              fs.writeFileSync(path.join(jobDir, 'cli-output.log'), logLines.join('\n'), 'utf8');
              debugLog(`Wrote cli-output.log (${logLines.join('\n').length} chars)`);
            } catch (e) {
              debugLog(`Failed to write cli-output.log: ${e.message}`);
            }
          }
          break;
        }
      }

      if (!jobDir) {
        debugLog(`Run directory not created after 5s. Latest: ${getLatestRunDir(rootDir)}`);
      }

      jsonResponse(res, 200, {
        success: true,
        jobDir: jobDir || null,
        pid: child.pid,
      });
      return;
    }

    if (pathname === '/api/progress' && method === 'GET') {
      const jobDirParam = url.searchParams.get('jobDir');
      let statusPath;
      if (jobDirParam) {
        statusPath = path.join(jobDirParam, 'run-status.json');
      } else {
        const latestDir = getLatestRunDir(rootDir);
        if (!latestDir) {
          jsonResponse(res, 200, { running: false, run: null, attempts: [] });
          return;
        }
        statusPath = path.join(latestDir, 'run-status.json');
      }

      if (!fs.existsSync(statusPath)) {
        jsonResponse(res, 200, { running: false, run: null, attempts: [] });
        return;
      }

      try {
        const status = JSON.parse(fs.readFileSync(statusPath, 'utf-8'));
        const isRunning = status.latestStatus !== 'passed' && status.latestStatus !== 'agentError' && status.attemptsUsed < (status.run?.maxRetries || 10);
        const currentAttemptNum = (status.attemptsUsed || 0) + (isRunning ? 1 : 0);
        let phase = 'idle';
        if (status.latestStatus === 'agentError') {
          phase = 'error';
        } else if (isRunning) {
          phase = 'running';
        } else if (status.latestStatus === 'passed') {
          phase = 'completed';
        } else if (status.attemptsUsed >= (status.run?.maxRetries || 10)) {
          phase = 'failed';
        }
        jsonResponse(res, 200, {
          running: isRunning,
          attemptNumber: currentAttemptNum,
          phase,
          run: {
            jobDir: path.dirname(statusPath),
            objective: status.run?.objective || 'Unknown',
            model: status.run?.model || 'Unknown',
            startedAt: status.run?.startedAt || null,
            attemptsUsed: status.attemptsUsed || 0,
            latestStatus: status.latestStatus || 'unknown',
            maxRetries: status.run?.maxRetries || 10,
          },
          attempts: status.attempts || [],
        });
      } catch (err) {
        errorResponse(res, 500, `Failed to read run status: ${err.message}`);
      }
      return;
    }

    if (pathname === '/api/runs' && method === 'GET') {
      const runs = getAllRuns(rootDir);
      jsonResponse(res, 200, { runs });
      return;
    }

    const runsResultMatch = pathname.match(/^\/api\/runs\/([^/]+)\/result$/);
    if (runsResultMatch) {
      const timestamp = runsResultMatch[1];
      const resultPath = path.join(rootDir, 'runs', timestamp, 'result.json');
      if (!fs.existsSync(resultPath)) {
        errorResponse(res, 404, `Result not found for run: ${timestamp}`);
        return;
      }
      try {
        const result = JSON.parse(fs.readFileSync(resultPath, 'utf-8'));
        jsonResponse(res, 200, result);
      } catch (err) {
        errorResponse(res, 500, `Failed to read result: ${err.message}`);
      }
      return;
    }

    const attemptsOutputMatch = pathname.match(/^\/api\/runs\/([^/]+)\/attempts\/(\d+)\/output$/);
    if (attemptsOutputMatch) {
      const timestamp = attemptsOutputMatch[1];
      const attemptNum = parseInt(attemptsOutputMatch[2], 10);
      const attemptDirName = `attempt-${String(attemptNum).padStart(3, '0')}`;
      const outputPath = path.join(rootDir, 'runs', timestamp, attemptDirName, 'output.txt');
      if (!fs.existsSync(outputPath)) {
        errorResponse(res, 404, `Output not found for run ${timestamp}, attempt ${attemptNum}`);
        return;
      }
      const output = fs.readFileSync(outputPath, 'utf-8');
      res.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Security-Policy': "default-src 'self'",
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(output);
      return;
    }

    const attemptsValidationMatch = pathname.match(/^\/api\/runs\/([^/]+)\/attempts\/(\d+)\/validation$/);
    if (attemptsValidationMatch) {
      const timestamp = attemptsValidationMatch[1];
      const attemptNum = parseInt(attemptsValidationMatch[2], 10);
      const attemptDirName = `attempt-${String(attemptNum).padStart(3, '0')}`;
      const validationPath = path.join(rootDir, 'runs', timestamp, attemptDirName, 'validation.json');
      if (!fs.existsSync(validationPath)) {
        errorResponse(res, 404, `Validation not found for run ${timestamp}, attempt ${attemptNum}`);
        return;
      }
      try {
        const validation = JSON.parse(fs.readFileSync(validationPath, 'utf-8'));
        jsonResponse(res, 200, validation);
      } catch (err) {
        errorResponse(res, 500, `Failed to read validation: ${err.message}`);
      }
      return;
    }

    if (pathname === '/api/debug' && method === 'GET') {
      const runsDir = path.join(rootDir, 'runs');
      const runDirs = fs.existsSync(runsDir)
        ? fs.readdirSync(runsDir).filter(d => fs.statSync(path.join(runsDir, d)).isDirectory()).sort().reverse().slice(0, 3)
        : [];

      const runSnapshots = runDirs.map(dir => {
        const sp = path.join(runsDir, dir, 'run-status.json');
        const rp = path.join(runsDir, dir, 'result.json');
        let status = null, result = null;
        try { if (fs.existsSync(sp)) status = JSON.parse(fs.readFileSync(sp, 'utf-8')); } catch (_) {}
        try { if (fs.existsSync(rp)) result = JSON.parse(fs.readFileSync(rp, 'utf-8')); } catch (_) {}

        const attemptDir = path.join(runsDir, dir, 'attempt-001');
        const outputExists = fs.existsSync(path.join(attemptDir, 'output.txt'));
        const planExists = fs.existsSync(path.join(attemptDir, 'plan.md'));

        return {
          dir,
          status: status ? { attemptsUsed: status.attemptsUsed, latestStatus: status.latestStatus } : null,
          result: result ? { passed: result.passed, attemptsUsed: result.attemptsUsed } : null,
          attempt001: { outputExists, planExists },
        };
      });

      jsonResponse(res, 200, {
        debug: debug,
        pid: process.pid,
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        rootDir,
        runsDir: runsDir,
        runsDirExists: fs.existsSync(runsDir),
        childProcesses: childProcesses.map(c => ({ pid: c.pid, age: ((Date.now() - c.startedAt) / 1000).toFixed(1) + 's' })),
        recentRuns: runSnapshots,
      });
      return;
    }

    errorResponse(res, 404, `Endpoint not found: ${method} ${pathname}`);
  } catch (err) {
    if (err.message === 'Malformed JSON in request body') {
      errorResponse(res, 400, err.message);
      return;
    }
    console.error(`[loop-agent-ui] Error handling ${method} ${pathname}:`, err);
    errorResponse(res, 500, `Internal server error: ${err.message}`);
  }
}

module.exports = { handleRequest };
