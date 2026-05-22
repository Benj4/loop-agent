const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const storage = require('./storage');

/**
 * Parse a single newline-delimited JSON line from opencode --format json
 * and return a human-readable string, or null to suppress the line.
 */
function formatOpencodeEvent(line) {
  let event;
  try { event = JSON.parse(line); } catch { return line; }

  const { type, part } = event;
  switch (type) {
    case 'step_start':
      return '[opencode] --- step start ---';

    case 'step_finish': {
      const reason = part?.reason ?? '';
      return `[opencode] --- step finish (${reason}) ---`;
    }

    case 'text': {
      const text = part?.text?.trim();
      const partType = part?.type;
      if (partType === 'thinking' || partType === 'reasoning') {
        return text ? `[thinking] ${text}` : null;
      }
      return text ? text : null;
    }

    case 'thinking':
    case 'reasoning': {
      const text = part?.text?.trim();
      return text ? `[thinking] ${text}` : null;
    }

    case 'tool_use': {
      const tool = part?.tool ?? '';
      const title = part?.state?.title ?? '';
      const out = part?.state?.output ?? '';
      const lines = [`[tool: ${tool}] ${title}`];
      if (out.trim()) lines.push(out.trim());
      return lines.join('\n');
    }

    default:
      return line;
  }
}

function extractTextFromOpencodeJsonLines(output) {
  const chunks = [];
  for (const line of output.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (event.type === 'text') {
      const partType = event.part?.type;
      if (partType && partType !== 'text') {
        continue;
      }
      const text = event.part?.text;
      if (typeof text === 'string' && text.trim()) {
        chunks.push(text.trim());
      }
    }
  }
  return chunks.join(' ').trim();
}

function logOpencodeArgs(label, args) {
  console.log(`[loop-agent] opencode ${label} args: ${JSON.stringify(args)}`);
}

/**
 * Stream a spawned opencode process to outputPath, pretty-printing to console.
 * Returns true if the process exited with a non-zero code or failed to start.
 * @param {string[]} args
 * @param {string} cwd
 * @param {string} outputPath
 * @returns {Promise<boolean>} agentError
 */
async function spawnOpencodeStream(args, cwd, outputPath) {
  const outputStream = await fs.open(outputPath, 'a'); // append so both phases share output.txt
  let agentError = false;
  await new Promise((resolve) => {
    logOpencodeArgs('execution', args);
    const child = spawn('opencode', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], shell: true });

    let stdoutBuf = '';
    child.stdout.on('data', (data) => {
      outputStream.write(data);
      stdoutBuf += data.toString();
      const lines = stdoutBuf.split('\n');
      stdoutBuf = lines.pop();
      for (const line of lines) {
        if (!line.trim()) continue;
        const formatted = formatOpencodeEvent(line);
        if (formatted !== null) process.stdout.write(formatted + '\n');
      }
    });

    child.stderr.on('data', (data) => { outputStream.write(data); process.stderr.write(data); });

    child.on('error', (err) => {
      const msg = `[loop-agent] Failed to start opencode: ${err.message}\n`;
      outputStream.write(msg);
      process.stderr.write(msg);
      agentError = true;
      outputStream.close();
      resolve();
    });
    child.on('exit', (code) => {
      if (stdoutBuf.trim()) {
        const formatted = formatOpencodeEvent(stdoutBuf);
        if (formatted !== null) process.stdout.write(formatted + '\n');
      }
      agentError = code !== 0;
      outputStream.close();
      resolve();
    });
  });
  return agentError;
}

function buildValidationErrorText(stdout, stderr) {
  let text = '';
  if (stdout.trim()) {
    text += 'STDOUT:\n' + stdout.trim() + '\n';
  }
  if (stderr.trim()) {
    text += 'STDERR:\n' + stderr.trim() + '\n';
  }
  return text || 'No validation error output.';
}

async function runExecutionStep(config, attemptDir, planPath, outputPath, options = {}) {
  const { includeValidationError = false, validationErrorPath = null } = options;
  const execPrompt = [
    '## Objective',
    config.objective,
    '',
    ...(includeValidationError
      ? ['The previous validation failed. The error output is attached as validation-error.txt.']
      : []),
    'Execute the plan from the attached plan.md to achieve the objective.',
    'Do NOT run the validation script.',
  ].join('\n');

  const tempPromptPath = path.join(
    os.tmpdir(),
    `loop-agent-prompt-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.md`
  );

  try {
    await fs.writeFile(tempPromptPath, execPrompt, 'utf8');
    const args = [
      'run',
      'Execute the attached instructions and plan to achieve the objective.',
      '--file', tempPromptPath,
      '--file', planPath,
      ...(includeValidationError && validationErrorPath ? ['--file', validationErrorPath] : []),
      '--format', 'json',
      '--model', config.model,
    ];
    if (typeof config.variant === 'string' && config.variant.trim()) {
      args.push('--variant', config.variant.trim());
    }
    if (config.thinking === true) args.push('--thinking');
    if (config.skipPermissions === true) args.push('--dangerously-skip-permissions');
    return await spawnOpencodeStream(args, attemptDir, outputPath);
  } finally {
    await fs.unlink(tempPromptPath).catch(() => {});
  }
}

/**
 * Planning phase: call opencode once just to generate the plan.
 * Returns the plan text (markdown string).
 * @param {object} config
 * @param {string} attemptDir
 * @param {string|null} prevAttemptDir
 * @param {string} olderShortPlansSection
 * @returns {Promise<string>}
 */
async function runPlanningStep(config, attemptDir, prevAttemptDir, olderShortPlansSection) {
  let planPrompt;
  if (!prevAttemptDir) {
    planPrompt = [
      '## Objective',
      config.objective,
      '',
      '## Task',
      'Write a detailed implementation plan in markdown to achieve the objective above.',
      'Output ONLY the markdown content of the plan.',
      'Do not create any files. Do not execute anything.',
    ].join('\n');
  } else {
    planPrompt = [
      '## Objective',
      config.objective,
      '',
      '## Important: Previous Attempt Failed',
      'Your previous attempt did NOT pass validation.',
      'The attached files include the previous plan.md and validation.json with failure details.',
      'Study them carefully, then write a NEW plan that addresses the failure.',
      '',
      olderShortPlansSection,
      '## Novelty Requirements',
      'First, identify the single most likely root cause from validation.json in 1-2 sentences.',
      'Then propose exactly two distinct approaches (A and B) to fix it.',
      'Choose one approach and explain why it is better for this failure.',
      'The chosen approach must differ from the previous attempt in at least one major dimension:',
      '- architecture or execution flow',
      '- data handling strategy',
      '- tools or implementation technique',
      '- verification strategy',
      'Include a section titled "What I will not repeat" with exactly 2 bullets.',
      'Map each major implementation step to a specific failure signal from validation.json.',
      '',
      '## Task',
      'Write a detailed NEW implementation plan in markdown.',
      'Output ONLY the markdown content of the plan.',
      'Do not create any files. Do not execute anything.',
    ].join('\n');
  }

  const planPromptPath = path.join(attemptDir, 'plan-prompt.md');
  await fs.writeFile(planPromptPath, planPrompt, 'utf8');

  const args = [
    'run',
    'Read the attached plan-prompt.md and output a markdown plan as instructed. Output ONLY the plan markdown.',
    '--file', planPromptPath,
    '--format', 'json',
    '--model', config.model,
  ];
  if (typeof config.variant === 'string' && config.variant.trim()) {
    args.push('--variant', config.variant.trim());
  }
  if (config.thinking === true) args.push('--thinking');
  if (config.skipPermissions === true) args.push('--dangerously-skip-permissions');
  if (prevAttemptDir) {
    args.push('--file', path.join(prevAttemptDir, 'plan.md'));
    args.push('--file', path.join(prevAttemptDir, 'validation.json'));
  }

  logOpencodeArgs('planning', args);
  const result = spawnSync('opencode', args, { cwd: attemptDir, shell: true, encoding: 'utf8' });
  if (result.error) throw result.error;

  const planContent = extractTextFromOpencodeJsonLines(result.stdout || '');
  if (!planContent) throw new Error('Planning step returned empty output.');
  return planContent;
}

/**
 * Use opencode to generate a short AI summary of the plan.
 * planPath is guaranteed to exist since we write it before calling this.
 * @param {object} config
 * @param {string} planPath
 * @param {string} attemptDir
 * @returns {string}
 */
function extractShortPlan(config, planPath, attemptDir) {
  try {
    const aiPrompt = [
      'Summarize the attached plan.md.',
      'Mainly summarizes the implementation section.',
      'Return only a concise summary of the main steps or strategy in 1-3 sentences.',
    ].join(' ');

    const summaryArgs = [
      'run',
      aiPrompt,
      '--file', planPath,
      '--format', 'json',
      '--model', config.model,
      ...(typeof config.variant === 'string' && config.variant.trim()
        ? ['--variant', config.variant.trim()]
        : []),
      ...(config.thinking === true ? ['--thinking'] : []),
    ];
    logOpencodeArgs('summary', summaryArgs);

    const aiResult = spawnSync('opencode', summaryArgs, { cwd: attemptDir, shell: true, encoding: 'utf8' });
    if (aiResult.error) throw aiResult.error;
    const summary = extractTextFromOpencodeJsonLines(aiResult.stdout || '');
    return summary || '[opencode summary empty]';
  } catch (e) {
    return '[plan summary failed]';
  }
}

/**
 * Orchestrate a single agent attempt + validation
 * @param {object} config - user config
 * @param {string} jobDir - directory for the run
 * @param {number} attemptNumber - 1-based attempt number
 * @param {string|null} prevAttemptDir - previous attempt dir (if any)
 * @returns {Promise<{passed: boolean, agentError: boolean}>}
 */
async function runAttempt(config, jobDir, attemptNumber, prevAttemptDir) {
  // 1. Create attempt directory and get artifact paths
  const { planPath, outputPath, validationPath } = await storage.createAttemptDir(jobDir, attemptNumber);
  const attemptDir = path.dirname(planPath);
  const startedAt = new Date().toISOString();

  const statusPath = path.join(jobDir, 'run-status.json');
  const runStatus = await storage.readJsonFile(statusPath);
  const allPastAttempts = Array.isArray(runStatus?.attempts) ? runStatus.attempts : [];
  const olderAttempts = allPastAttempts.filter(
    (entry) => Number.isInteger(entry?.attemptNumber) && entry.attemptNumber < attemptNumber - 1
  );
  const olderShortPlansSection = olderAttempts.length
    ? [
      '## Older Attempt History',
      ...olderAttempts.map((entry) => {
        const sp = typeof entry.shortPlan === 'string' && entry.shortPlan.trim()
          ? entry.shortPlan.trim()
          : '[shortPlan missing]';
        const stderr = typeof entry.validation?.stderr === 'string' && entry.validation.stderr.trim()
          ? ` | stderr: ${entry.validation.stderr.trim()}`
          : '';
        return `- Attempt ${entry.attemptNumber} (${entry.status || 'unknown'}): ${sp}${stderr}`;
      }),
      '',
    ].join('\n')
    : '';

  let agentError = false;
  let planContent = '';

  // 2. Planning phase — agent produces the plan, we write plan.md
  console.log('[loop-agent] Step 1/2 — Planning...');
  try {
    planContent = await runPlanningStep(config, attemptDir, prevAttemptDir, olderShortPlansSection);
    await fs.writeFile(planPath, planContent, 'utf8');
    // Also write plan to output.txt so UI can show it live
    await fs.writeFile(outputPath, `[planning] ${new Date().toISOString()}\n${planContent}\n`, 'utf8');
    console.log('[loop-agent] plan.md written.');
  } catch (err) {
    const msg = `[loop-agent] Planning step failed: ${err.message}\n`;
    process.stderr.write(msg);
    planContent = `# Plan\n\n[Planning step failed: ${err.message}]`;
    await fs.writeFile(planPath, planContent, 'utf8');
    // Write error to output.txt so UI can show it
    await fs.writeFile(outputPath, `[error] ${new Date().toISOString()}\n${msg}\n`, 'utf8');
    agentError = true;
  }

  // 3. Execution phase — agent receives the plan and executes it
  if (!agentError) {
    console.log('[loop-agent] Step 2/2 — Executing...');
    agentError = await runExecutionStep(config, attemptDir, planPath, outputPath);
  }

  // 4. Validation loop: can run multiple times if exit code is 2 (continue)
  const vCmd = config.validationScript;
  let vStdout = '', vStderr = '', vExit = null;
  let passed = false;
  let continueAttempt = true;
  let executionCycle = 0;
  const MAX_EXECUTION_CYCLES = 5; // cap retries within same attempt to prevent infinite loops
  // Track previous validation error output for use in next opencode cycle
  let prevValidationStdout = '', prevValidationStderr = '';

  while (continueAttempt && executionCycle < MAX_EXECUTION_CYCLES) {
    executionCycle++;
    continueAttempt = false; // assume we won't loop unless exit code is 2

    // Re-run execution phase if this is a continuation (cycle > 1)
    if (executionCycle > 1 && !agentError) {
      console.log(`[loop-agent] Step 2/2 (retry #${executionCycle - 1}) — Executing...`);
      const validationErrorPath = path.join(attemptDir, 'validation-error.txt');
      const validationErrorText = buildValidationErrorText(prevValidationStdout, prevValidationStderr);
      await fs.writeFile(validationErrorPath, validationErrorText, 'utf8');
      agentError = await runExecutionStep(config, attemptDir, planPath, outputPath, {
        includeValidationError: true,
        validationErrorPath,
      });
    }

    // Run validation script
    vStdout = '';
    vStderr = '';
    await new Promise((resolve) => {
      const proc = spawn(vCmd, {
        cwd: jobDir,
        shell: true,
        env: { ...process.env, LOOP_AGENT_JOB_DIR: jobDir, LOOP_AGENT_ATTEMPT_DIR: attemptDir },
      });
      proc.stdout.on('data', (d) => { vStdout += d; process.stdout.write(d); });
      proc.stderr.on('data', (d) => { vStderr += d; process.stderr.write(d); });
      proc.on('error', (err) => {
        const msg = `[loop-agent] Failed to start validation script: ${err.message}\n`;
        vStderr += msg;
        process.stderr.write(msg);
        vExit = 127;
        resolve();
      });
      proc.on('exit', (code) => { vExit = code ?? 1; resolve(); });
    });

    // Save current validation output for next cycle
    prevValidationStdout = vStdout;
    prevValidationStderr = vStderr;

    // Check exit code to determine next action
    if (vExit === 0) {
      // Success: exit code 0 = pass
      passed = true;
      continueAttempt = false;
      console.log('[loop-agent] Validation passed (exit 0).');
    } else if (vExit === 2) {
      // Continue attempt: exit code 2 = fail validation but continue in same attempt
      passed = false;
      continueAttempt = true;
      // Print the error output for code 2 so user sees why it failed
      console.log('[loop-agent] Validation failed with code 2 — continuing in same attempt...');
      if (vStdout.trim()) {
        console.log('[loop-agent] Validation stdout (code 2):\n' + vStdout.trim());
      }
      if (vStderr.trim()) {
        console.error('[loop-agent] Validation stderr (code 2):\n' + vStderr.trim());
      }
    } else {
      // Fail attempt: any other exit code = fail and move to new attempt
      passed = false;
      continueAttempt = false;
      console.log(`[loop-agent] Validation failed (exit ${vExit}) — will move to new attempt.`);
    }
  }

  if (executionCycle >= MAX_EXECUTION_CYCLES && vExit !== 0) {
    console.log(`[loop-agent] Max validation retries (${MAX_EXECUTION_CYCLES}) reached within attempt — moving to next attempt.`);
  }

  // 5. Save validation.json (with final validation result)
  const finishedAt = new Date().toISOString();
  const validation = { passed, exitCode: vExit, stdout: vStdout, stderr: vStderr, timestamp: finishedAt };
  await storage.saveValidation(validationPath, validation);

  // 6. Extract short plan summary via AI (plan.md is guaranteed to exist)
  const shortPlan = extractShortPlan(config, planPath, attemptDir);

  // 7. Return result with metadata for status tracking
  return {
    passed,
    agentError,
    attemptDir,
    startedAt,
    finishedAt,
    durationSeconds: (new Date(finishedAt) - new Date(startedAt)) / 1000,
    validation,
    shortPlan,
  };
}

module.exports = { runAttempt };
