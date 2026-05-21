#!/usr/bin/env node
// Cross-platform validation script for the hello-world test objective.
// Checks that src/hello.js exists and that hello() returns 'hello world'.
// Uses LOOP_AGENT_ATTEMPT_DIR env var (set by loop-agent) as the root directory.
const path = require('node:path');
const fs = require('node:fs');

const root = process.env.LOOP_AGENT_ATTEMPT_DIR || process.cwd();
const TARGET = path.resolve(root, 'src', 'hello.js');

if (!fs.existsSync(TARGET)) {
  console.error(`FAIL: ${TARGET} does not exist`);
  process.exit(1);
}

let mod;
try {
  mod = require(TARGET);
} catch (err) {
  console.error(`FAIL: could not require ${TARGET}: ${err.message}`);
  process.exit(1);
}

if (typeof mod.hello !== 'function') {
  console.error(`FAIL: src/hello.js does not export a 'hello' function (got ${typeof mod.hello})`);
  process.exit(1);
}

let result;
try {
  result = mod.hello();
} catch (err) {
  console.error(`FAIL: hello() threw an error: ${err.message}`);
  process.exit(1);
}

if (result === 'hello world') {
  console.log("PASS: hello() returned 'hello world'");
  process.exit(0);
} else {
  console.error(`FAIL: hello() returned ${JSON.stringify(result)}, expected 'hello world'`);
  process.exit(1);
}
