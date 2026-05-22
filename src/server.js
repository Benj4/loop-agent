const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { handleRequest } = require('./routes');

const ROOT_DIR = path.resolve(__dirname, '..');
const UI_DIR = path.join(__dirname, 'ui');

let DEBUG = false;
let childProcesses = [];

function isDebug() {
  return DEBUG;
}

function debugLog(...args) {
  if (DEBUG) console.log('[loop-agent-ui:debug]', ...args);
}

function parsePort() {
  const envPort = process.env.LOOP_AGENT_UI_PORT;
  if (envPort) {
    const parsed = parseInt(envPort, 10);
    if (!isNaN(parsed) && parsed > 0 && parsed < 65536) {
      return parsed;
    }
  }
  const argIndex = process.argv.indexOf('--port');
  if (argIndex !== -1 && process.argv[argIndex + 1]) {
    const parsed = parseInt(process.argv[argIndex + 1], 10);
    if (!isNaN(parsed) && parsed > 0 && parsed < 65536) {
      return parsed;
    }
  }
  return 8080;
}

function parseDebug() {
  if (process.env.LOOP_AGENT_UI_DEBUG === 'true' || process.env.LOOP_AGENT_UI_DEBUG === '1') {
    return true;
  }
  if (process.argv.includes('--debug') || process.argv.includes('-d')) {
    return true;
  }
  return false;
}

function serveStaticFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const contentTypes = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
  };

  fs.readFile(filePath, (err, data) => {
    if (err) {
      debugLog(`Static file 404: ${filePath} (${err.code})`);
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': contentTypes[ext] || 'application/octet-stream',
      'Content-Length': data.length,
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self';",
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
    });
    res.end(data);
    debugLog(`Served static: ${filePath} (${data.length} bytes)`);
  });
}

const server = http.createServer((req, res) => {
  const startTs = Date.now();
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  debugLog(`Request: ${req.method} ${pathname} (from ${req.socket.remoteAddress || 'unknown'})`);

  if (pathname.startsWith('/api/')) {
    handleRequest(req, res, url, ROOT_DIR, { debug: DEBUG, debugLog, childProcesses });
    const elapsed = Date.now() - startTs;
    debugLog(`Response: ${req.method} ${pathname} completed in ${elapsed}ms`);
    return;
  }

  if (pathname === '/' || pathname === '/index.html') {
    serveStaticFile(res, path.join(UI_DIR, 'index.html'));
    const elapsed = Date.now() - startTs;
    debugLog(`Served index.html (${elapsed}ms)`);
    return;
  }

  const safePath = path.normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, '');
  const filePath = path.join(UI_DIR, safePath);

  if (!filePath.startsWith(UI_DIR)) {
    debugLog(`Forbidden path traversal attempt: ${pathname}`);
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Forbidden');
    return;
  }

  serveStaticFile(res, filePath);
  const elapsed = Date.now() - startTs;
  debugLog(`Served static: ${pathname} (${elapsed}ms)`);
});

const PORT = parsePort();
DEBUG = parseDebug();

if (DEBUG) {
  console.log('[loop-agent-ui] Debug mode enabled');
  console.log('[loop-agent-ui] PID:', process.pid);
  console.log('[loop-agent-ui] Node version:', process.version);
  console.log('[loop-agent-ui] Platform:', process.platform, process.arch);
  console.log('[loop-agent-ui] CWD:', process.cwd());
  console.log('[loop-agent-ui] ROOT_DIR:', ROOT_DIR);
  console.log('[loop-agent-ui] UI_DIR:', UI_DIR);
  console.log('[loop-agent-ui] PATH:', process.env.PATH || '(not set)');
  console.log('[loop-agent-ui] opencode path:', process.env.PATH ? process.env.PATH.split(':').find(p => p.includes('opencode')) || 'not in PATH segments' : 'PATH not set');
  console.log('[loop-agent-ui] Port:', PORT);
  console.log('[loop-agent-ui] Max listeners:', server.getMaxListeners());
}

server.listen(PORT, () => {
  console.log(`[loop-agent-ui] Server running on http://localhost:${PORT}`);
  console.log(`[loop-agent-ui] Root directory: ${ROOT_DIR}`);
  if (DEBUG) {
    console.log(`[loop-agent-ui] Debug mode: ON (use --debug or LOOP_AGENT_UI_DEBUG=true)`);
  }
});

function gracefulShutdown(signal) {
  console.log(`[loop-agent-ui] Received ${signal}. Shutting down gracefully...`);

  if (childProcesses.length > 0) {
    console.log(`[loop-agent-ui] Killing ${childProcesses.length} child process(es)...`);
    for (const cp of childProcesses) {
      try {
        process.kill(-cp.pid, 'SIGTERM');
        debugLog(`Killed child process group ${cp.pid}`);
      } catch (e) {
        try { process.kill(cp.pid, 'SIGTERM'); } catch (_) {}
      }
    }
  }

  server.close(() => {
    console.log('[loop-agent-ui] HTTP server closed.');
    process.exit(0);
  });
  setTimeout(() => {
    console.error('[loop-agent-ui] Forced shutdown after timeout.');
    process.exit(1);
  }, 5000);
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('uncaughtException', (err) => {
  console.error('[loop-agent-ui] UNCAUGHT EXCEPTION:', err);
  if (DEBUG) console.error(err.stack);
});
process.on('unhandledRejection', (reason) => {
  console.error('[loop-agent-ui] UNHANDLED REJECTION:', reason);
  if (DEBUG && reason instanceof Error) console.error(reason.stack);
});

module.exports = { server, isDebug, debugLog, childProcesses };
