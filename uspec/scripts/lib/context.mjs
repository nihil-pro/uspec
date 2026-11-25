import fs from 'node:fs';
import { StateError, UspecError } from './errors.mjs';
import { findBinding, findStateRoot, readState } from './state.mjs';

export function sessionOf(ctx) {
  const id = ctx.sessionId ?? ctx.env?.QWEN_CODE_SESSION_ID;
  return typeof id === 'string' && id.trim() !== '' ? id.trim() : null;
}

function realCwd(cwd) {
  try {
    return fs.realpathSync(cwd);
  } catch {
    return cwd;
  }
}

// Locates the worktree and state of the command that is active for this session (or for the current directory).
export function findActive(ctx) {
  const sessionId = sessionOf(ctx);
  const binding = findBinding(ctx.cwd, sessionId);
  let root = null;
  if (binding) {
    if (binding.malformed || !binding.worktree) {
      throw new StateError(`${binding.file} is malformed. Delete it to continue.`);
    }
    root = binding.worktree;
  } else {
    root = findStateRoot(realCwd(ctx.cwd));
  }
  if (!root) return null;
  const state = readState(root);
  if (!state) return null;
  return { root, state, sessionId };
}

export function requireActive(ctx) {
  const active = findActive(ctx);
  if (!active) {
    throw new UspecError(
      'No uspec command is active in this session. Start one with /uspec:intent, /uspec:spec, /uspec:design or /uspec:update.',
    );
  }
  return active;
}
