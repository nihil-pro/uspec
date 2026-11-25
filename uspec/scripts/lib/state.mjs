import fs from 'node:fs';
import path from 'node:path';
import { StateError } from './errors.mjs';
import { isSafeId } from './ids.mjs';

export const STATE_DIR = '.uspec';
export const STATE_FILE = path.join(STATE_DIR, 'state.json');
export const SESSIONS_DIR = path.join(STATE_DIR, 'sessions');
export const STATE_VERSION = 1;
const ARTIFACT_TYPES = new Set(['intent', 'spec', 'design']);
const COMMANDS = new Set(['intent', 'spec', 'design', 'update']);

export function stateFilePath(root) {
  return path.join(root, STATE_FILE);
}

export function validateState(state) {
  const problems = [];
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  if (!isObj(state)) return ['state is not an object'];
  if (state.version !== STATE_VERSION) problems.push(`unsupported version ${JSON.stringify(state.version)}`);
  if (!COMMANDS.has(state.command)) problems.push('command is missing or unknown');
  if (!isObj(state.artifact)) {
    problems.push('artifact is missing');
  } else {
    if (!ARTIFACT_TYPES.has(state.artifact.type)) problems.push('artifact.type is missing or unknown');
    if (!isSafeId(state.artifact.id)) problems.push('artifact.id is missing or unsafe');
    if (state.artifact.intentId !== undefined && !isSafeId(state.artifact.intentId)) {
      problems.push('artifact.intentId is unsafe');
    }
  }
  for (const key of ['branch', 'base', 'target', 'mainRepo']) {
    if (typeof state[key] !== 'string' || state[key] === '') problems.push(`${key} is missing`);
  }
  if (!Number.isInteger(state.advisorRound) || state.advisorRound < 0) problems.push('advisorRound is invalid');
  return problems;
}

export function readState(root) {
  const file = stateFilePath(root);
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new StateError(`Cannot read ${file}: ${error.message}. Fix or delete it.`);
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new StateError(`${file} is not valid JSON (${error.message}). Fix or delete it to continue.`);
  }
  const problems = validateState(parsed);
  if (problems.length > 0) {
    throw new StateError(`${file} is malformed: ${problems.join('; ')}. Fix or delete it to continue.`);
  }
  return parsed;
}

export function writeState(root, state) {
  const problems = validateState(state);
  if (problems.length > 0) throw new StateError(`Refusing to write invalid state: ${problems.join('; ')}`);
  const file = stateFilePath(root);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(state, null, 2)}\n`);
  fs.renameSync(tmp, file);
}

export function clearState(root) {
  fs.rmSync(stateFilePath(root), { force: true });
}

// Walks up from `start` looking for a directory that holds .uspec/state.json (existence only, no parsing).
export function findStateRoot(start) {
  let dir = path.resolve(start);
  for (;;) {
    if (fs.existsSync(stateFilePath(dir))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

export const safeSessionName = (sessionId) => String(sessionId).replace(/[^A-Za-z0-9._-]/g, '_');

// Names of the sessions whose binding points at `worktree`.
export function sessionsBoundTo(mainRepo, worktree) {
  const dir = path.join(mainRepo, SESSIONS_DIR);
  let names;
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  const result = [];
  for (const name of names) {
    try {
      if (JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')).worktree === worktree) {
        result.push(name.replace(/\.json$/, ''));
      }
    } catch {
      // an unreadable binding cannot match this worktree
    }
  }
  return result;
}

export function sessionBindingPath(mainRepo, sessionId) {
  return path.join(mainRepo, SESSIONS_DIR, `${safeSessionName(sessionId)}.json`);
}

export function bindSession(mainRepo, sessionId, worktree) {
  if (!sessionId) return;
  const file = sessionBindingPath(mainRepo, sessionId);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify({ worktree }, null, 2)}\n`);
}

// Finds the worktree bound to a session by walking up from `start` to a directory with .uspec/sessions/<id>.json.
export function findBinding(start, sessionId) {
  if (!sessionId) return null;
  let dir = path.resolve(start);
  for (;;) {
    const file = sessionBindingPath(dir, sessionId);
    if (fs.existsSync(file)) {
      try {
        const data = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (typeof data.worktree === 'string' && data.worktree !== '') return { file, mainRepo: dir, worktree: data.worktree };
      } catch {
        return { file, mainRepo: dir, worktree: null, malformed: true };
      }
      return { file, mainRepo: dir, worktree: null, malformed: true };
    }
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

export function unbindWorktree(mainRepo, worktree) {
  const dir = path.join(mainRepo, SESSIONS_DIR);
  let names;
  try {
    names = fs.readdirSync(dir);
  } catch {
    return;
  }
  for (const name of names) {
    const file = path.join(dir, name);
    try {
      if (JSON.parse(fs.readFileSync(file, 'utf8')).worktree === worktree) fs.rmSync(file, { force: true });
    } catch {
      // an unreadable binding cannot match this worktree
    }
  }
}
