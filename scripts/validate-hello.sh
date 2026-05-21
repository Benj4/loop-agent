#!/usr/bin/env bash
# Simple pass/fail validation: checks that src/hello.js exists and exports
# a `hello` function that returns 'hello world'.
set -euo pipefail

TARGET="src/hello.js"

if [ ! -f "$TARGET" ]; then
  echo "FAIL: $TARGET does not exist" >&2
  exit 1
fi

RESULT=$(node -e "const { hello } = require('./$TARGET'); console.log(hello())" 2>&1)

if [ "$RESULT" = "hello world" ]; then
  echo "PASS: hello() returned 'hello world'"
  exit 0
else
  echo "FAIL: hello() returned: $RESULT" >&2
  exit 1
fi
