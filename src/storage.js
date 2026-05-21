const fs = require('node:fs/promises');
const path = require('node:path');

const RUNS_DIR = 'runs';

function padAttemptNumber(attemptNumber) {
  return String(attemptNumber).padStart(3, '0');
}

function formatTimestamp(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  return `${year}-${month}-${day}_${hours}-${minutes}-${seconds}`;
}

async function createJobDir() {
  const runsDir = path.resolve(process.cwd(), RUNS_DIR);
  await fs.mkdir(runsDir, { recursive: true });

  const timestamp = formatTimestamp(new Date());
  let attempt = 0;

  while (true) {
    const suffix = attempt === 0 ? '' : `-${String(attempt).padStart(2, '0')}`;
    const jobDir = path.join(runsDir, `${timestamp}${suffix}`);

    try {
      await fs.mkdir(jobDir);
      return jobDir;
    } catch (error) {
      if (error && error.code === 'EEXIST') {
        attempt += 1;
        continue;
      }
      throw error;
    }
  }
}

async function createAttemptDir(jobDir, attemptNumber) {
  const attemptDir = path.join(jobDir, `attempt-${padAttemptNumber(attemptNumber)}`);
  await fs.mkdir(attemptDir, { recursive: true });

  return {
    planPath: path.join(attemptDir, 'plan.md'),
    outputPath: path.join(attemptDir, 'output.txt'),
    validationPath: path.join(attemptDir, 'validation.json'),
  };
}

async function saveValidation(validationPath, data) {
  await fs.writeFile(validationPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

async function saveResult(jobDir, data) {
  const resultPath = path.join(jobDir, 'result.json');
  await fs.writeFile(resultPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

async function readJsonFile(filePath) {
  try {
    const content = await fs.readFile(filePath, 'utf8');
    return JSON.parse(content);
  } catch (error) {
    if (error && (error.code === 'ENOENT' || error instanceof SyntaxError)) {
      return null;
    }
    return null;
  }
}

// Per-run status file helpers
const STATUS_FILE = 'run-status.json';

async function initRunStatus(jobDir, config) {
  const statusPath = path.join(jobDir, STATUS_FILE);
  const status = {
    run: {
      objective: config.objective,
      model: config.model,
      validationScript: config.validationScript,
      maxRetries: config.maxRetries,
      startedAt: new Date().toISOString(),
      jobDir,
    },
    attempts: [],
    updatedAt: new Date().toISOString(),
  };
  await fs.writeFile(statusPath, JSON.stringify(status, null, 2) + '\n', 'utf8');
}

async function appendAttemptStatus(jobDir, attemptEntry) {
  const statusPath = path.join(jobDir, STATUS_FILE);
  let status;
  try {
    const content = await fs.readFile(statusPath, 'utf8');
    status = JSON.parse(content);
  } catch (e) {
    status = { run: {}, attempts: [], updatedAt: new Date().toISOString() };
  }
  status.attempts = status.attempts || [];
  status.attempts.push(attemptEntry);
  status.updatedAt = new Date().toISOString();
  status.attemptsUsed = status.attempts.length;
  status.latestStatus = attemptEntry.status;
  await fs.writeFile(statusPath, JSON.stringify(status, null, 2) + '\n', 'utf8');
}

async function copyRunArtifacts(config, jobDir) {
  const root = process.cwd();
  const vCmd = config.validationScript;
  const tokens = vCmd ? vCmd.split(/\s+/) : [];
  const scriptFile = tokens.find(t => /[/\\]/.test(t) || /\.(js|sh|py|rb|ts|mjs)$/i.test(t));
  if (!scriptFile) {
    throw new Error(`Could not locate a script file in validationScript "${vCmd}". Provide a file path (e.g. "node scripts/validate.js").`);
  }
  const srcPath = path.resolve(root, scriptFile);
  try {
    await fs.access(srcPath);
  } catch {
    throw new Error(`Validation script not found: ${srcPath}. Check that the file exists or fix the path in agent.config.json.`);
  }
  const destPath = path.resolve(jobDir, scriptFile);
  await fs.mkdir(path.dirname(destPath), { recursive: true });
  await fs.copyFile(srcPath, destPath);
  await fs.copyFile(path.join(root, 'agent.config.json'), path.join(jobDir, 'agent.config.json'));
}

module.exports = {
  createJobDir,
  createAttemptDir,
  saveValidation,
  saveResult,
  readJsonFile,
  initRunStatus,
  appendAttemptStatus,
  copyRunArtifacts,
};
