import fs from 'node:fs';
import path from 'node:path';
import { allowedPatterns, matchesAny } from './artifacts.mjs';
import { STATE_DIR, findBinding, findStateRoot, readState } from './state.mjs';

export function realpathLoose(target) {
  let current = path.resolve(target);
  const rest = [];
  for (;;) {
    try {
      return path.join(fs.realpathSync(current), ...rest.reverse());
    } catch {
      const parent = path.dirname(current);
      if (parent === current) return path.resolve(target);
      rest.push(path.basename(current));
      current = parent;
    }
  }
}

function relativeInside(root, file) {
  const rel = path.relative(root, file);
  if (rel === '') return '';
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return rel.split(path.sep).join('/');
}

export function targetPathOf(toolName, toolInput) {
  if (!toolInput || typeof toolInput !== 'object') return null;
  if (toolName === 'notebook_edit') return toolInput.notebook_path ?? null;
  return toolInput.file_path ?? null;
}

function judge(root, state, real, tmpDir) {
  const rel = relativeInside(root, real);
  if (rel === null) {
    const inTmp = tmpDir && relativeInside(realpathLoose(tmpDir), real) !== null;
    const inMainRepo = state.mainRepo && relativeInside(realpathLoose(state.mainRepo), real) !== null;
    if (inTmp && !inMainRepo) return { allow: true };
    return {
      allow: false,
      reason: `uspec: the active /uspec:${state.command} command works in ${root}; writes outside it are blocked (${real}).`,
    };
  }
  if (rel === STATE_DIR || rel.startsWith(`${STATE_DIR}/`)) {
    return { allow: false, reason: `uspec: ${STATE_DIR}/ is managed by the helper script; do not edit it with file tools.` };
  }
  const allowed = allowedPatterns(state.artifact.type, state.artifact.id);
  if (matchesAny(rel, allowed)) return { allow: true };
  return {
    allow: false,
    reason:
      `uspec: the active /uspec:${state.command} command (${state.artifact.type} ${state.artifact.id}) may only write: ` +
      `${allowed.join(', ')}. Blocked: ${rel || '.'}`,
  };
}

// Returns { allow: true } or { allow: false, reason }. No active command means no restrictions.
// A malformed state file blocks writes (fail-closed).
export function evaluateWrite({ filePath, cwd, sessionId, tmpDir }) {
  if (typeof filePath !== 'string' || filePath === '') return { allow: true };
  const real = realpathLoose(path.resolve(cwd, filePath));

  try {
    const binding = findBinding(cwd, sessionId);
    if (binding) {
      if (binding.malformed || !binding.worktree) {
        return { allow: false, reason: `uspec: ${binding.file} is malformed. Delete it to continue.` };
      }
      const state = readState(binding.worktree);
      if (state) return judge(realpathLoose(binding.worktree), state, real, tmpDir);
    }

    const targetRoot = findStateRoot(path.dirname(real));
    if (targetRoot) return judge(targetRoot, readState(targetRoot), real, tmpDir);

    const cwdRoot = findStateRoot(realpathLoose(cwd));
    if (cwdRoot) return judge(cwdRoot, readState(cwdRoot), real, tmpDir);
  } catch (error) {
    return { allow: false, reason: `uspec: ${error.message}` };
  }
  return { allow: true };
}
