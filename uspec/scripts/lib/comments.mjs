import { run } from './exec.mjs';
import { UspecError } from './errors.mjs';

const GITHUB_QUERY = `
query($owner:String!,$name:String!,$number:Int!){
  repository(owner:$owner,name:$name){
    pullRequest(number:$number){
      title url
      reviewThreads(first:100){nodes{isResolved isOutdated path line comments(first:50){nodes{author{login} body}}}}
      comments(first:100){nodes{author{login} body}}
      reviews(first:50){nodes{author{login} state body}}
    }
  }
}`;

const oneLine = (text) => String(text ?? '').trim();

export function normalizeGithub(data) {
  const pr = data?.data?.repository?.pullRequest;
  if (!pr) return { url: null, items: [] };
  const items = [];
  for (const thread of pr.reviewThreads?.nodes ?? []) {
    if (thread.isResolved) continue;
    const [first, ...rest] = thread.comments?.nodes ?? [];
    if (!first) continue;
    items.push({
      kind: 'thread',
      path: thread.path ?? null,
      line: thread.line ?? null,
      outdated: Boolean(thread.isOutdated),
      author: first.author?.login ?? 'unknown',
      body: oneLine(first.body),
      replies: rest.map((c) => ({ author: c.author?.login ?? 'unknown', body: oneLine(c.body) })),
    });
  }
  for (const review of pr.reviews?.nodes ?? []) {
    if (!oneLine(review.body) || review.state === 'APPROVED') continue;
    items.push({ kind: 'review', state: review.state, author: review.author?.login ?? 'unknown', body: oneLine(review.body) });
  }
  for (const comment of pr.comments?.nodes ?? []) {
    if (!oneLine(comment.body)) continue;
    items.push({ kind: 'comment', author: comment.author?.login ?? 'unknown', body: oneLine(comment.body) });
  }
  return { url: pr.url ?? null, items };
}

export function normalizeGitlab(discussions) {
  const items = [];
  for (const discussion of discussions ?? []) {
    const notes = (discussion.notes ?? []).filter((n) => !n.system);
    if (notes.length === 0) continue;
    const resolvable = notes.some((n) => n.resolvable);
    if (resolvable && notes.filter((n) => n.resolvable).every((n) => n.resolved)) continue;
    const [first, ...rest] = notes;
    items.push({
      kind: resolvable ? 'thread' : 'comment',
      path: first.position?.new_path ?? null,
      line: first.position?.new_line ?? null,
      author: first.author?.username ?? 'unknown',
      body: oneLine(first.body),
      replies: rest.map((n) => ({ author: n.author?.username ?? 'unknown', body: oneLine(n.body) })),
    });
  }
  return { items };
}

function parseJson(text, what) {
  try {
    return JSON.parse(text);
  } catch {
    throw new UspecError(`Could not parse ${what} output as JSON.`);
  }
}

function requireTool(result, tool) {
  if (result.missing) throw new UspecError(`${tool} is not installed. Install it, or ask the user to paste the review comments.`);
  if (result.code !== 0) {
    throw new UspecError(`${tool} failed: ${(result.stderr || result.stdout).trim()}. Check authentication, or ask the user to paste the review comments.`);
  }
}

export function fetchGithubComments({ cwd, host, repoPath, branch }) {
  const repo = `${host}/${repoPath}`;
  const list = run('gh', ['pr', 'list', '-R', repo, '--head', branch, '--state', 'open', '--json', 'number,url', '--limit', '1'], { cwd });
  requireTool(list, 'gh');
  const prs = parseJson(list.stdout || '[]', 'gh pr list');
  if (prs.length === 0) throw new UspecError(`No open pull request found for branch ${branch}.`);
  const [owner, name] = repoPath.split('/');
  const graph = run(
    'gh',
    ['api', '--hostname', host, 'graphql', '-f', `query=${GITHUB_QUERY}`, '-F', `owner=${owner}`, '-F', `name=${name}`, '-F', `number=${prs[0].number}`],
    { cwd },
  );
  requireTool(graph, 'gh');
  const normalized = normalizeGithub(parseJson(graph.stdout, 'gh api graphql'));
  return { number: prs[0].number, url: normalized.url ?? prs[0].url, items: normalized.items };
}

export function fetchGitlabComments({ cwd, host, repoPath, branch }) {
  const project = encodeURIComponent(repoPath);
  const mrs = run(
    'glab',
    ['api', '--hostname', host, `projects/${project}/merge_requests?source_branch=${encodeURIComponent(branch)}&state=opened`],
    { cwd },
  );
  requireTool(mrs, 'glab');
  const list = parseJson(mrs.stdout || '[]', 'glab api merge_requests');
  if (list.length === 0) throw new UspecError(`No open merge request found for branch ${branch}.`);
  const mr = list[0];
  const discussions = run('glab', ['api', '--hostname', host, `projects/${project}/merge_requests/${mr.iid}/discussions?per_page=100`], { cwd });
  requireTool(discussions, 'glab');
  const normalized = normalizeGitlab(parseJson(discussions.stdout || '[]', 'glab api discussions'));
  return { number: mr.iid, url: mr.web_url ?? null, items: normalized.items };
}
