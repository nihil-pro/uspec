import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { allowedPatterns, matchesAny } from '../scripts/lib/artifacts.mjs';
import { evaluateWrite } from '../scripts/lib/guard-core.mjs';
import { bindSession, writeState } from '../scripts/lib/state.mjs';
import { runGuard, tmpDir, write } from './helpers.mjs';

function state(root, overrides = {}) {
  return {
    version: 1,
    command: 'spec',
    artifact: { type: 'spec', id: 'F-1', intentId: 'P-1' },
    branch: 'spec/F-1',
    base: 'feature/F-1',
    target: 'feature/F-1',
    mainRepo: root,
    worktree: root,
    advisorRound: 0,
    ...overrides,
  };
}

test('allowed patterns per artifact', () => {
  assert.deepEqual(allowedPatterns('intent', 'P-1'), ['intents/P-1.md']);
  assert.deepEqual(allowedPatterns('spec', 'F-1'), ['features/F-1/spec.md']);
  assert.deepEqual(allowedPatterns('design', 'F-1'), ['features/F-1/design.md', 'abilities/**']);
  assert.ok(matchesAny('abilities/orders/api.yaml', ['abilities/**']));
  assert.ok(!matchesAny('abilitiesx/y', ['abilities/**']));
  assert.ok(!matchesAny('features/F-2/spec.md', ['features/F-1/spec.md']));
});

test('no state anywhere: everything is allowed', () => {
  const dir = tmpDir();
  assert.deepEqual(evaluateWrite({ filePath: path.join(dir, 'a.txt'), cwd: dir, sessionId: 's' }), { allow: true });
});

test('active spec: only its own file is writable', () => {
  const root = tmpDir();
  writeState(root, state(root));
  const ok = evaluateWrite({ filePath: path.join(root, 'features/F-1/spec.md'), cwd: root, sessionId: 's' });
  assert.equal(ok.allow, true);
  for (const bad of ['features/F-1/design.md', 'features/F-2/spec.md', 'README.md', 'intents/P-1.md']) {
    const r = evaluateWrite({ filePath: path.join(root, bad), cwd: root, sessionId: 's' });
    assert.equal(r.allow, false, bad);
    assert.match(r.reason, /may only write/);
  }
});

test('relative paths resolve against cwd; traversal out of the worktree is blocked', () => {
  const root = tmpDir();
  writeState(root, state(root));
  assert.equal(evaluateWrite({ filePath: 'features/F-1/spec.md', cwd: root, sessionId: 's' }).allow, true);
  const sneaky = evaluateWrite({ filePath: 'features/F-1/../../../outside.txt', cwd: root, sessionId: 's' });
  assert.equal(sneaky.allow, false);
});

test('symlink pointing outside is resolved and blocked', () => {
  const root = tmpDir();
  const outside = tmpDir();
  writeState(root, state(root));
  fs.mkdirSync(path.join(root, 'features'));
  fs.symlinkSync(outside, path.join(root, 'features', 'F-1'));
  const r = evaluateWrite({ filePath: path.join(root, 'features/F-1/spec.md'), cwd: root, sessionId: 's' });
  assert.equal(r.allow, false);
});

test('design may write abilities/ but not other features', () => {
  const root = tmpDir();
  writeState(root, state(root, { command: 'design', artifact: { type: 'design', id: 'F-1' } }));
  assert.equal(evaluateWrite({ filePath: path.join(root, 'abilities/orders/a.yaml'), cwd: root }).allow, true);
  assert.equal(evaluateWrite({ filePath: path.join(root, 'features/F-1/design.md'), cwd: root }).allow, true);
  assert.equal(evaluateWrite({ filePath: path.join(root, 'features/F-1/spec.md'), cwd: root }).allow, false);
});

test('the helper-managed state directory cannot be edited by file tools', () => {
  const root = tmpDir();
  writeState(root, state(root));
  const r = evaluateWrite({ filePath: path.join(root, '.uspec/state.json'), cwd: root });
  assert.equal(r.allow, false);
  assert.match(r.reason, /managed by the helper/);
});

test('malformed state blocks writes (fail-closed)', () => {
  const root = tmpDir();
  write(path.join(root, '.uspec/state.json'), '{ not json');
  const r = evaluateWrite({ filePath: path.join(root, 'features/F-1/spec.md'), cwd: root });
  assert.equal(r.allow, false);
  assert.match(r.reason, /not valid JSON/);

  write(path.join(root, '.uspec/state.json'), JSON.stringify({ version: 1 }));
  const r2 = evaluateWrite({ filePath: path.join(root, 'x.md'), cwd: root });
  assert.equal(r2.allow, false);
  assert.match(r2.reason, /malformed/);
});

test('session binding makes a session in the main repo write only into its worktree', () => {
  const main = tmpDir();
  const worktree = path.join(main, '.qwen', 'worktrees', 'spec-F-1');
  fs.mkdirSync(worktree, { recursive: true });
  writeState(worktree, state(main, { worktree }));
  bindSession(main, 'sess-1', worktree);

  assert.equal(evaluateWrite({ filePath: path.join(worktree, 'features/F-1/spec.md'), cwd: main, sessionId: 'sess-1' }).allow, true);
  assert.equal(evaluateWrite({ filePath: path.join(main, 'README.md'), cwd: main, sessionId: 'sess-1' }).allow, false);
  assert.equal(evaluateWrite({ filePath: path.join(worktree, 'other.md'), cwd: main, sessionId: 'sess-1' }).allow, false);
  // another session in the same repo is not restricted
  assert.equal(evaluateWrite({ filePath: path.join(main, 'README.md'), cwd: main, sessionId: 'sess-2' }).allow, true);
  // the temp dir stays writable for scratch files
  assert.equal(evaluateWrite({ filePath: path.join(tmpDir(), 'scratch.txt'), cwd: main, sessionId: 'sess-1', tmpDir: path.dirname(tmpDir()) }).allow, true);
});

test('malformed session binding blocks (fail-closed)', () => {
  const main = tmpDir();
  write(path.join(main, '.uspec/sessions/sess-1.json'), 'nope');
  const r = evaluateWrite({ filePath: path.join(main, 'README.md'), cwd: main, sessionId: 'sess-1' });
  assert.equal(r.allow, false);
});

test('guard script emits a PreToolUse deny decision and exits 0', () => {
  const root = tmpDir();
  writeState(root, state(root));
  const denied = runGuard({
    session_id: 'x', cwd: root, hook_event_name: 'PreToolUse', tool_name: 'write_file',
    tool_input: { file_path: path.join(root, 'README.md'), content: 'x' },
  });
  assert.equal(denied.code, 0);
  assert.equal(denied.json.hookSpecificOutput.permissionDecision, 'deny');
  assert.equal(denied.json.hookSpecificOutput.hookEventName, 'PreToolUse');
  assert.match(denied.json.hookSpecificOutput.permissionDecisionReason, /uspec/);

  const allowed = runGuard({
    session_id: 'x', cwd: root, tool_name: 'edit',
    tool_input: { file_path: path.join(root, 'features/F-1/spec.md'), old_string: 'a', new_string: 'b' },
  });
  assert.equal(allowed.code, 0);
  assert.equal(allowed.json, null);

  const nb = runGuard({
    session_id: 'x', cwd: root, tool_name: 'notebook_edit',
    tool_input: { notebook_path: path.join(root, 'n.ipynb') },
  });
  assert.equal(nb.json.hookSpecificOutput.permissionDecision, 'deny');
});

test('guard script ignores garbage input', () => {
  const r = runGuard({ cwd: tmpDir(), tool_name: 'write_file', tool_input: null });
  assert.equal(r.code, 0);
  assert.equal(r.json, null);
});
