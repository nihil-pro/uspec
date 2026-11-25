#!/usr/bin/env node
// PreToolUse hook: restricts write_file / edit / notebook_edit to the active uspec command's paths.
import os from 'node:os';
import { evaluateWrite, targetPathOf } from './lib/guard-core.mjs';

function readStdin() {
  return new Promise((resolve) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => (data += chunk));
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', () => resolve(data));
  });
}

function deny(reason) {
  process.stdout.write(
    `${JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: reason,
      },
    })}\n`,
  );
}

const raw = await readStdin();
let input;
try {
  input = JSON.parse(raw || '{}');
} catch {
  process.exit(0);
}

const result = evaluateWrite({
  filePath: targetPathOf(input.tool_name, input.tool_input),
  cwd: input.cwd || process.cwd(),
  sessionId: input.session_id,
  tmpDir: os.tmpdir(),
});
if (!result.allow) deny(result.reason);
process.exit(0);
