#!/usr/bin/env node
// Uses LOOP_AGENT_ATTEMPT_DIR env var (set by loop-agent) as the root directory.
const path = require('node:path');
const fs = require('node:fs');

const root = process.env.LOOP_AGENT_ATTEMPT_DIR || process.cwd();
const TARGET = path.resolve(root, 'src', 'picktwo.js');


if (!fs.existsSync(TARGET)) {
  console.error(`[validate-script] FAIL: ${TARGET} does not exist`);
  process.exit(2);
}


let mod;
try {
  mod = require(TARGET);
} catch (err) {
  console.error(`[validate-script] FAIL: could not require ${TARGET}: ${err.message}`);
  process.exit(2);
}


if (typeof mod.picktwo !== 'function') {
  console.error(`[validate-script] FAIL: src/picktwo.js does not export a 'picktwo' function (got ${typeof mod.picktwo})`);
  process.exit(2);
}


let result;
try {
  const K = 2;
  // an array of random 50 numbers
  const randomarr = Array.from({ length: 50 }, () => Math.random() );
  // console.log(`[validate-script] randomarr =`, randomarr);
  result = mod.picktwo(randomarr, K);
} catch (err) {
  console.error(`[validate-script] FAIL: picktwo() threw an error: ${err.message}`);
  process.exit(2);
}

// validate, the results must be a array
if (!Array.isArray(result)) {
  console.error(`[validate-script] FAIL: picktwo() did not return an array (got ${typeof result})`);
  process.exit(1);
}

if (result.length === 0) {
  console.error('[validate-script] FAIL: picktwo() returned an empty array');
  process.exit(1);
}

// sum all numbers in result array
const sum = result.reduce((acc, num) => acc + num, 0);

if (sum >= 10) {
  console.log("[validate-script] PASS: picktwo() returned", sum, result);
  process.exit(0);
} else {
  console.error(`[validate-script] FAIL: picktwo() returned ${JSON.stringify(result)}, expected the numbers sum 10`);
  process.exit(1);
}
