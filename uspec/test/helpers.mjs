import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const HELPER = path.join(ROOT, 'scripts', 'uspec.mjs');
export const GUARD = path.join(ROOT, 'scripts', 'guard.mjs');

export function tmpDir(prefix = 'uspec-test-') {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
}

export function sh(cwd, cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    input: opts.input,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ...(opts.env ?? {}) },
  });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

export function git(cwd, ...args) {
  const r = sh(cwd, 'git', args);
  if (r.code !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`);
  return r.stdout.trim();
}

const IDENTITY = ['-c', 'user.name=Test', '-c', 'user.email=test@example.com'];

export function commitAll(cwd, message) {
  git(cwd, 'add', '-A');
  git(cwd, ...IDENTITY, 'commit', '-q', '-m', message);
}

// A bare "remote" plus a working clone with a master branch.
export function makeRepo({ withRemote = true } = {}) {
  const base = tmpDir();
  const work = path.join(base, 'work');
  fs.mkdirSync(work);
  git(work, 'init', '-q');
  git(work, 'symbolic-ref', 'HEAD', 'refs/heads/master');
  git(work, 'config', 'user.name', 'Test');
  git(work, 'config', 'user.email', 'test@example.com');
  fs.writeFileSync(path.join(work, 'README.md'), '# specs\n');
  commitAll(work, 'initial');
  let remote = null;
  if (withRemote) {
    remote = path.join(base, 'remote.git');
    git(base, 'init', '-q', '--bare', remote);
    git(remote, 'symbolic-ref', 'HEAD', 'refs/heads/master');
    git(work, 'remote', 'add', 'origin', remote);
    git(work, 'push', '-q', '-u', 'origin', 'master');
  }
  return { base, work: fs.realpathSync(work), remote };
}

export function helper(cwd, args, { session = 's1', env = {} } = {}) {
  const r = sh(cwd, process.execPath, [HELPER, ...args], {
    env: { QWEN_CODE_SESSION_ID: session, HOME: cwd, ...env },
  });
  let json = null;
  try {
    json = JSON.parse(r.stdout);
  } catch {
    // keep raw output for the assertion message
  }
  return { code: r.code, json, raw: r.stdout, stderr: r.stderr };
}

export function runGuard(input, { env = {} } = {}) {
  const r = sh(input.cwd ?? process.cwd(), process.execPath, [GUARD], {
    input: JSON.stringify(input),
    env,
  });
  let json = null;
  try {
    json = r.stdout.trim() ? JSON.parse(r.stdout) : null;
  } catch {
    // ignore
  }
  return { code: r.code, json };
}

export function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}
