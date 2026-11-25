import { spawnSync } from 'node:child_process';
import { UspecError } from './errors.mjs';

export function run(cmd, args, { cwd, input, env } = {}) {
  const result = spawnSync(cmd, args, {
    cwd,
    input,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ...(env ?? {}) },
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) {
    const missing = result.error.code === 'ENOENT';
    return { code: missing ? 127 : 1, stdout: '', stderr: String(result.error.message), missing };
  }
  return { code: result.status ?? 1, stdout: result.stdout ?? '', stderr: result.stderr ?? '', missing: false };
}

export function git(cwd, args, { allowFail = false, input } = {}) {
  const result = run('git', args, { cwd, input });
  if (result.code !== 0 && !allowFail) {
    const detail = (result.stderr || result.stdout).trim();
    throw new UspecError(`git ${args.join(' ')} failed: ${detail}`);
  }
  return result;
}

export function out(cwd, args) {
  return git(cwd, args).stdout.trim();
}
