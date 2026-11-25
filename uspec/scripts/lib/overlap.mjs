import { git } from './exec.mjs';
import { bestRef, remoteName } from './git.mjs';

function designBranches(cwd) {
  const remote = remoteName(cwd);
  const patterns = ['refs/heads/design/', ...(remote ? [`refs/remotes/${remote}/design/`] : [])];
  const text = git(cwd, ['for-each-ref', '--format=%(refname)', ...patterns]).stdout;
  const names = new Set();
  for (const ref of text.split('\n')) {
    if (!ref) continue;
    names.add(ref.replace(/^refs\/heads\//, '').replace(/^refs\/remotes\/[^/]+\//, ''));
  }
  return [...names];
}

// For every other design/<id> branch, lists the ability files it changes relative to its feature branch,
// and the subset that overlaps with `paths`.
export function findAbilityOverlaps(cwd, { ownId, paths }) {
  const wanted = new Set(paths.map((p) => p.replace(/^\/+/, '')));
  const result = [];
  for (const branch of designBranches(cwd)) {
    const id = branch.slice('design/'.length);
    if (id === ownId) continue;
    const head = bestRef(cwd, branch);
    const base = bestRef(cwd, `feature/${id}`);
    if (!head || !base) continue;
    const diff = git(cwd, ['diff', '--name-only', `${base}...${head}`, '--', 'abilities'], { allowFail: true });
    if (diff.code !== 0) continue;
    const touched = diff.stdout.split('\n').filter(Boolean);
    const overlapping = touched.filter((file) => wanted.has(file));
    if (touched.length > 0) result.push({ branch, touched, overlapping });
  }
  return result;
}
