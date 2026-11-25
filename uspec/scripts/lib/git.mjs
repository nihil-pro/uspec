import fs from 'node:fs';
import path from 'node:path';
import { UspecError } from './errors.mjs';
import { git } from './exec.mjs';

export const DEV_BRANCH_NAMES = ['dev', 'develop', 'development'];

export function repoInfo(cwd) {
  const result = git(cwd, ['rev-parse', '--show-toplevel', '--git-common-dir'], { allowFail: true });
  if (result.code !== 0) throw new UspecError(`Not inside a git repository: ${cwd}`);
  const [top, common] = result.stdout.trim().split('\n');
  const toplevel = fs.realpathSync(top);
  const commonDir = fs.realpathSync(path.resolve(fs.realpathSync(cwd), common));
  if (path.basename(commonDir) !== '.git') {
    throw new UspecError(`Unsupported repository layout (git common dir is ${commonDir}); a regular clone is required.`);
  }
  return { toplevel, commonDir, mainRepo: path.dirname(commonDir) };
}

export function remoteName(cwd) {
  const names = git(cwd, ['remote'], { allowFail: true }).stdout.split('\n').map((s) => s.trim()).filter(Boolean);
  if (names.includes('origin')) return 'origin';
  return names[0] ?? null;
}

export function fetchAll(cwd) {
  const remote = remoteName(cwd);
  if (!remote) return { remote: null, ok: true };
  const result = git(cwd, ['fetch', '--prune', remote], { allowFail: true });
  return { remote, ok: result.code === 0, error: result.code === 0 ? null : result.stderr.trim() };
}

export function refExists(cwd, ref) {
  return git(cwd, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], { allowFail: true }).code === 0;
}

export function localBranchExists(cwd, name) {
  return refExists(cwd, `refs/heads/${name}`);
}

export function remoteBranchExists(cwd, name, remote = remoteName(cwd)) {
  return Boolean(remote) && refExists(cwd, `refs/remotes/${remote}/${name}`);
}

export function branchExists(cwd, name) {
  return localBranchExists(cwd, name) || remoteBranchExists(cwd, name);
}

export function isAncestor(cwd, ancestor, descendant) {
  return git(cwd, ['merge-base', '--is-ancestor', ancestor, descendant], { allowFail: true }).code === 0;
}

// Prefers the remote-tracking ref (the shared truth), unless the local branch has commits the remote lacks.
export function bestRef(cwd, name) {
  const remote = remoteName(cwd);
  const remoteRef = remote ? `refs/remotes/${remote}/${name}` : null;
  const localRef = `refs/heads/${name}`;
  const hasRemote = remoteRef !== null && refExists(cwd, remoteRef);
  const hasLocal = refExists(cwd, localRef);
  if (hasRemote && hasLocal) return isAncestor(cwd, remoteRef, localRef) ? localRef : remoteRef;
  if (hasRemote) return remoteRef;
  if (hasLocal) return localRef;
  return null;
}

export function defaultBranch(cwd) {
  for (const name of ['master', 'main']) {
    if (branchExists(cwd, name)) return name;
  }
  const remote = remoteName(cwd);
  if (remote) {
    const head = git(cwd, ['symbolic-ref', '--quiet', '--short', `refs/remotes/${remote}/HEAD`], { allowFail: true });
    if (head.code === 0) return head.stdout.trim().replace(`${remote}/`, '');
  }
  throw new UspecError('Cannot find the master branch (looked for master and main).');
}

// Creates the local branch from the remote one, or fast-forwards it. Never rewrites diverged history.
export function syncLocalBranch(cwd, name) {
  const remote = remoteName(cwd);
  const hasRemote = remoteBranchExists(cwd, name, remote);
  const hasLocal = localBranchExists(cwd, name);
  if (!hasLocal && hasRemote) {
    git(cwd, ['branch', '--no-track', name, `refs/remotes/${remote}/${name}`]);
    return true;
  }
  if (hasLocal && hasRemote) {
    git(cwd, ['fetch', remote, `refs/heads/${name}:refs/heads/${name}`], { allowFail: true });
  }
  return hasLocal || hasRemote;
}

export function fileAtRef(cwd, ref, file) {
  return git(cwd, ['cat-file', '-e', `${ref}:${file}`], { allowFail: true }).code === 0;
}

export function showFile(cwd, ref, file) {
  return git(cwd, ['show', `${ref}:${file}`]).stdout;
}

export function currentBranch(cwd) {
  return git(cwd, ['branch', '--show-current']).stdout.trim();
}

export function isClean(cwd) {
  return git(cwd, ['status', '--porcelain', '--untracked-files=all']).stdout.trim() === '';
}

export function listWorktrees(cwd) {
  const text = git(cwd, ['worktree', 'list', '--porcelain']).stdout;
  const trees = [];
  for (const block of text.split(/\n\n+/)) {
    const entry = {};
    for (const line of block.split('\n')) {
      if (line.startsWith('worktree ')) entry.path = line.slice(9);
      else if (line.startsWith('branch ')) entry.branch = line.slice(7).replace('refs/heads/', '');
    }
    if (entry.path) {
      try {
        entry.path = fs.realpathSync(entry.path);
      } catch {
        // keep the recorded path when the directory is gone
      }
      trees.push(entry);
    }
  }
  return trees;
}

export function worktreeForBranch(cwd, branch) {
  return listWorktrees(cwd).find((tree) => tree.branch === branch) ?? null;
}

export function branchSlug(branch) {
  return branch.replace(/[^A-Za-z0-9._-]+/g, '-');
}

export function ensureExcluded(commonDir, patterns) {
  const file = path.join(commonDir, 'info', 'exclude');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const lines = new Set(current.split(/\r?\n/));
  const missing = patterns.filter((pattern) => !lines.has(pattern));
  if (missing.length === 0) return;
  const prefix = current === '' || current.endsWith('\n') ? '' : '\n';
  fs.appendFileSync(file, `${prefix}${missing.join('\n')}\n`);
}

function shortName(refname) {
  return refname
    .replace(/^refs\/heads\//, '')
    .replace(/^refs\/remotes\/[^/]+\//, '');
}

function listBranchesByDate(cwd, prefix) {
  const remote = remoteName(cwd);
  const patterns = [`refs/heads/${prefix}`, ...(remote ? [`refs/remotes/${remote}/${prefix}`] : [])];
  const text = git(cwd, ['for-each-ref', '--format=%(refname)%09%(creatordate:unix)', ...patterns]).stdout;
  const byName = new Map();
  for (const line of text.split('\n')) {
    if (!line) continue;
    const [refname, stamp] = line.split('\t');
    const name = shortName(refname);
    if (name.endsWith('/HEAD')) continue;
    const date = Number(stamp) || 0;
    byName.set(name, Math.max(byName.get(name) ?? 0, date));
  }
  return [...byName.entries()]
    .map(([name, date]) => ({ name, date }))
    .sort((a, b) => b.date - a.date || (a.name < b.name ? 1 : -1));
}

// Base branch choices for a new feature branch: 2 newest releases + dev branch + master,
// or 3 newest releases + master when there is no dev branch. "Newest" is by the tip commit date.
export function listBaseChoices(cwd) {
  const master = defaultBranch(cwd);
  const releases = listBranchesByDate(cwd, 'release/');
  const dev = DEV_BRANCH_NAMES.find((name) => branchExists(cwd, name)) ?? null;
  const picked = releases.slice(0, dev ? 2 : 3).map((entry) => entry.name);
  const choices = [...picked, ...(dev ? [dev] : []), master];
  return { choices, master, dev, releases: picked };
}
