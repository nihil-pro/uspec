import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { listBaseChoices } from '../scripts/lib/git.mjs';
import { git, makeRepo } from './helpers.mjs';

function branchWithDate(cwd, branch, isoDate) {
  git(cwd, 'checkout', '-q', '-b', branch, 'master');
  const r = spawnSync(
    'git',
    ['-c', 'user.name=T', '-c', 'user.email=t@example.com', 'commit', '-q', '--allow-empty', '-m', branch],
    { cwd, env: { ...process.env, GIT_AUTHOR_DATE: isoDate, GIT_COMMITTER_DATE: isoDate }, encoding: 'utf8' },
  );
  if (r.status !== 0) throw new Error(r.stderr);
  git(cwd, 'checkout', '-q', 'master');
}

test('base choices: 3 newest releases + master when there is no dev branch', () => {
  const { work } = makeRepo();
  branchWithDate(work, 'release/1.0.0', '2024-01-01T00:00:00Z');
  branchWithDate(work, 'release/1.1.0', '2024-03-01T00:00:00Z');
  branchWithDate(work, 'release/1.2.0', '2024-02-01T00:00:00Z');
  branchWithDate(work, 'release/0.9.0', '2023-01-01T00:00:00Z');
  git(work, 'push', '-q', 'origin', '--all');
  const r = listBaseChoices(work);
  assert.deepEqual(r.choices, ['release/1.1.0', 'release/1.2.0', 'release/1.0.0', 'master']);
  assert.equal(r.dev, null);
});

test('base choices: 2 newest releases + develop + master when a dev branch exists', () => {
  const { work } = makeRepo();
  branchWithDate(work, 'release/1.0.0', '2024-01-01T00:00:00Z');
  branchWithDate(work, 'release/1.1.0', '2024-03-01T00:00:00Z');
  branchWithDate(work, 'release/1.2.0', '2024-02-01T00:00:00Z');
  git(work, 'branch', 'develop');
  const r = listBaseChoices(work);
  assert.deepEqual(r.choices, ['release/1.1.0', 'release/1.2.0', 'develop', 'master']);
  assert.equal(r.dev, 'develop');
});

test('base choices: "development" counts as a dev branch; only master when there are no releases', () => {
  const { work } = makeRepo();
  git(work, 'branch', 'development');
  assert.deepEqual(listBaseChoices(work).choices, ['development', 'master']);
});

test('base choices include remote-only releases once', () => {
  const { work } = makeRepo();
  branchWithDate(work, 'release/2.0.0', '2024-05-01T00:00:00Z');
  git(work, 'push', '-q', 'origin', 'release/2.0.0');
  git(work, 'branch', '-q', '-D', 'release/2.0.0');
  git(work, 'fetch', '-q', 'origin');
  assert.deepEqual(listBaseChoices(work).choices, ['release/2.0.0', 'master']);
});
