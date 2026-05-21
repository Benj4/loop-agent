#!/usr/bin/env node
const fs = require('node:fs/promises');
const path = require('node:path');
const storage = require('./storage');
const runner = require('./runner');
const CONFIG_FILE = path.resolve(process.cwd(), 'agent.config.json');

function logProgress(msg) {
  console.log(`[loop-agent] ${msg}`);
}

async function loadAndValidateConfig() {
  let config;
  try {
    const text = await fs.readFile(CONFIG_FILE, 'utf8');
    config = JSON.parse(text);
  } catch (err) {
    throw new Error('Could not load agent.config.json: ' + err.message);
  }
  // Required fields
  const required = ['objective', 'validationScript', 'maxRetries', 'model'];
  for (const key of required) {
    if (!(key in config)) {
      throw new Error(`Missing required field in config: ${key}`);
    }
  }
  if (
    typeof config.maxRetries !== 'number' ||
    !Number.isInteger(config.maxRetries) ||
    config.maxRetries < 1
  ) {
    throw new Error('maxRetries must be a positive integer');
  }
  if ('thinking' in config && typeof config.thinking !== 'boolean') {
    throw new Error('thinking must be a boolean when provided');
  }
  if ('variant' in config && typeof config.variant !== 'string') {
    throw new Error('variant must be a string when provided');
  }
  return config;
}

async function main() {
  const startTs = Date.now();
  let jobDir;
  try {
    const config = await loadAndValidateConfig();
    logProgress(`Objective: ${config.objective}`);
    logProgress(`Max retries: ${config.maxRetries}`);
    logProgress('Creating job directory...');
    jobDir = await storage.createJobDir();
    logProgress(`Job directory: ${jobDir}`);
    await storage.copyRunArtifacts(config, jobDir);
    // Initialize per-run status file
    await storage.initRunStatus(jobDir, config);
    let passed = false, agentError = false;
    let attempt = 0;
    let prevAttemptDir = null;
    for (attempt = 1; attempt <= config.maxRetries; attempt++) {
      logProgress(`\n--- Attempt ${attempt} ---`);
      let result;
      let attemptStatus = {};
      try {
        result = await runner.runAttempt(config, jobDir, attempt, prevAttemptDir);
        attemptStatus = {
          attemptNumber: attempt,
          status: result.passed ? 'passed' : (result.agentError ? 'agentError' : 'failed'),
          startedAt: result.startedAt,
          finishedAt: result.finishedAt,
          durationSeconds: result.durationSeconds,
          attemptDir: result.attemptDir,
          shortPlan: result.shortPlan,
          validation: result.validation,
        };
      } catch (err) {
        logProgress(`Attempt ${attempt} runner error: ${err.message}`);
        agentError = true;
        attemptStatus = {
          attemptNumber: attempt,
          status: 'agentError',
          startedAt: null,
          finishedAt: null,
          durationSeconds: null,
          attemptDir: prevAttemptDir,
          shortPlan: '[runner error]',
          validation: { passed: false, exitCode: null, stdout: '', stderr: err.message, timestamp: new Date().toISOString() },
        };
        result = { passed: false, agentError: true };
      }
      // Always append to status file
      await storage.appendAttemptStatus(jobDir, attemptStatus);
      passed = !!result.passed;
      agentError = !!result.agentError;
      const attemptDir = path.join(jobDir, `attempt-${String(attempt).padStart(3, '0')}`);
      logProgress(`Attempt ${attempt} result: passed=${passed}, agentError=${agentError}`);
      if (passed) {
        const duration = ((Date.now() - startTs) / 1000).toFixed(1);
        logProgress(`\nSuccess after ${attempt} attempt(s) [${duration}s]. Writing result.json and exiting.`);
        await storage.saveResult(jobDir, {
          passed: true,
          attempt,
          attemptsUsed: attempt,
          totalAttempts: config.maxRetries,
          jobDir,
          finishedAt: new Date().toISOString(),
          durationSeconds: Number(duration),
        });
        process.exit(0);
      }
      prevAttemptDir = attemptDir;
      if (attempt < config.maxRetries) {
        logProgress(`Validation failed, retrying...`);
      } else {
        logProgress('\nFAILED: All attempts exhausted.');
        const duration = ((Date.now() - startTs) / 1000).toFixed(1);
        await storage.saveResult(jobDir, {
          passed: false,
          attempt,
          attemptsUsed: attempt,
          totalAttempts: config.maxRetries,
          jobDir,
          finishedAt: new Date().toISOString(),
          durationSeconds: Number(duration),
        });
        process.exit(1);
      }
    }
  } catch (err) {
    logProgress('Critical error: ' + err.message);
    if (jobDir) {
      // Append a final agentError attempt to status file
      await storage.appendAttemptStatus(jobDir, {
        attemptNumber: null,
        status: 'agentError',
        startedAt: null,
        finishedAt: null,
        durationSeconds: null,
        attemptDir: null,
        shortPlan: '[critical error]',
        validation: { passed: false, exitCode: null, stdout: '', stderr: err.message, timestamp: new Date().toISOString() },
      });
      await storage.saveResult(jobDir, {
        passed: false,
        attempt: null,
        attemptsUsed: 0,
        totalAttempts: 0,
        jobDir,
        error: err.message,
        finishedAt: new Date().toISOString(),
        durationSeconds: Number(((Date.now() - startTs) / 1000).toFixed(1)),
      });
    }
    process.exit(1);
  }
}

main();
