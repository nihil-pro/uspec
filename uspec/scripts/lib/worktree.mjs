import fs from 'node:fs';
import path from 'node:path';
import { UspecError } from './errors.mjs';
import { git } from './exec.mjs';
import {
  branchExists,
  branchSlug,
  ensureExcluded,
  isClean,
  listWorktrees,
  localBranchExists,
  remoteBranchExists,
  remoteName,
  worktreeForBranch,
} from './git.mjs';

export const WORKTREES_DIR = path.join('.qwen', 'worktrees');

export function worktreePathFor(mainRepo, branch) {
  return path.join(mainRepo, WORKTREES_DIR, branchSlug(branch));
}

// Creates (or reuses) a worktree that has `branch` checked out.
// `startRef` is only used when the branch does not exist yet. Returns { path, created, warnings }.
export function ensureWorktree({ mainRepo, commonDir, branch, startRef, allowDirty = false }) {
  const warnings = [];
  ensureExcluded(commonDir, ['/.uspec/', '/.qwen/worktrees/']);
  git(mainRepo, ['worktree', 'prune'], { allowFail: true });

  const existing = worktreeForBranch(mainRepo, branch);
  if (existing) {
    const real = fs.realpathSync(mainRepo);
    if (existing.path === real) {
      throw new UspecError(
        `Branch ${branch} is checked out in the main working tree (${existing.path}). Switch that checkout to another branch first.`,
      );
    }
    if (!fs.existsSync(existing.path)) {
      throw new UspecError(`The registered worktree for ${branch} is missing on disk (${existing.path}). Run "git worktree prune" and retry.`);
    }
    if (!allowDirty && !isClean(existing.path)) {
      throw new UspecError(
        `The worktree for ${branch} at ${existing.path} has uncommitted changes (probably from another session). ` +
          'Commit, discard or finish that work first.',
      );
    }
    const remote = remoteName(mainRepo);
    if (remote && remoteBranchExists(mainRepo, branch, remote)) {
      const ff = git(existing.path, ['merge', '--ff-only', `refs/remotes/${remote}/${branch}`], { allowFail: true });
      if (ff.code !== 0) warnings.push(`${branch} could not be fast-forwarded to ${remote}/${branch}; local commits are kept as they are.`);
    }
    return { path: existing.path, created: false, warnings };
  }

  const target = worktreePathFor(mainRepo, branch);
  if (fs.existsSync(target)) {
    throw new UspecError(`${target} already exists but is not a worktree of ${branch}. Remove or rename it and retry.`);
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });

  if (localBranchExists(mainRepo, branch)) {
    git(mainRepo, ['worktree', 'add', target, branch]);
  } else {
    const remote = remoteName(mainRepo);
    if (remote && remoteBranchExists(mainRepo, branch, remote)) {
      git(mainRepo, ['worktree', 'add', '-b', branch, target, `refs/remotes/${remote}/${branch}`]);
    } else if (startRef) {
      git(mainRepo, ['worktree', 'add', '--no-track', '-b', branch, target, startRef]);
    } else {
      throw new UspecError(`Branch ${branch} does not exist and no start point was given.`);
    }
  }
  return { path: fs.realpathSync(target), created: true, warnings };
}

export function otherWorktrees(mainRepo) {
  return listWorktrees(mainRepo).filter((tree) => tree.path !== fs.realpathSync(mainRepo));
}

export { branchExists };
