import fs from 'node:fs';
import path from 'node:path';
import { REVIEWER_ROLES, artifactPath, branchFor, matchesAny, submitPatterns } from './artifacts.mjs';
import { findActive, requireActive, sessionOf } from './context.mjs';
import { loadConfig } from './config.mjs';
import { fetchGithubComments, fetchGitlabComments } from './comments.mjs';
import { UspecError } from './errors.mjs';
import { git } from './exec.mjs';
import { parseFrontMatter } from './frontmatter.mjs';
import {
  bestRef,
  branchExists,
  defaultBranch,
  fetchAll,
  fileAtRef,
  listBaseChoices,
  localBranchExists,
  remoteBranchExists,
  remoteName,
  repoInfo,
  showFile,
  worktreeForBranch,
} from './git.mjs';
import { buildPrLink, detectProvider, parseRemoteUrl, resolveCommentsSource } from './hosting.mjs';
import { validateId } from './ids.mjs';
import { findAbilityOverlaps } from './overlap.mjs';
import {
  STATE_VERSION,
  bindSession,
  clearState,
  readState,
  safeSessionName,
  sessionsBoundTo,
  unbindWorktree,
  writeState,
} from './state.mjs';
import { changedFiles, validateArtifact } from './validate.mjs';
import { ensureWorktree } from './worktree.mjs';

function prepare(ctx) {
  const info = repoInfo(ctx.cwd);
  const config = loadConfig({ env: ctx.env, repoRoot: info.mainRepo, home: ctx.home });
  const active = findActive(ctx);
  if (active) {
    throw new UspecError(
      `Another uspec command is already active in this session: /uspec:${active.state.command} ` +
        `${active.state.artifact.type} ${active.state.artifact.id} (${active.root}). Finish it with /uspec:submit first.`,
    );
  }
  const fetched = fetchAll(info.mainRepo);
  const warnings = [];
  if (fetched.remote && !fetched.ok) warnings.push(`git fetch failed, working with local refs only: ${fetched.error}`);
  if (!fetched.remote) warnings.push('The repository has no remote; nothing can be pushed until one is added.');
  return { info, config, warnings, master: defaultBranch(info.mainRepo) };
}

function makeState({ info, command, artifact, branch, base, target, worktree, extra = {} }) {
  return {
    version: STATE_VERSION,
    command,
    artifact,
    branch,
    base,
    target,
    mainRepo: info.mainRepo,
    worktree,
    advisorRound: 0,
    startedAt: new Date().toISOString(),
    ...extra,
  };
}

function sameWork(a, b) {
  return a && a.command === b.command && a.artifact.type === b.artifact.type && a.artifact.id === b.artifact.id;
}

// Creates or adopts the worktree for `branch`, writes the state and binds the session to it.
function openWorkspace(ctx, { info, command, artifact, branch, base, target, startRef, extra, warnings }) {
  const existing = worktreeForBranch(info.mainRepo, branch);
  let resumed = false;
  let allowDirty = false;
  if (existing && fs.existsSync(existing.path)) {
    const prior = readState(existing.path);
    if (prior) {
      if (!sameWork(prior, { command, artifact })) {
        throw new UspecError(
          `The worktree ${existing.path} is busy with /uspec:${prior.command} ${prior.artifact.type} ${prior.artifact.id}. ` +
            'Finish it with /uspec:submit first.',
        );
      }
      resumed = true;
      allowDirty = true;
    }
  }
  const tree = ensureWorktree({ mainRepo: info.mainRepo, commonDir: info.commonDir, branch, startRef, allowDirty });
  warnings.push(...tree.warnings);
  const me = safeSessionName(sessionOf(ctx) ?? '');
  const others = sessionsBoundTo(info.mainRepo, tree.path).filter((name) => name !== me);
  if (others.length > 0) {
    warnings.push(
      `This worktree was last used by another session (${others.join(', ')}). If that session is still running, stop it: two sessions editing one artifact overwrite each other.`,
    );
  }
  const prior = readState(tree.path);
  const state = makeState({ info, command, artifact, branch, base, target, worktree: tree.path, extra });
  if (resumed && prior) state.advisorRound = prior.advisorRound;
  if (resumed && prior?.archiveIntent) state.archiveIntent = true;
  writeState(tree.path, state);
  bindSession(info.mainRepo, sessionOf(ctx), tree.path);
  return { tree, state, resumed: resumed || !tree.created };
}

function describeStart({ ctx, state, tree, resumed, warnings, config, extra = {} }) {
  const rel = artifactPath(state.artifact.type, state.artifact.id);
  const file = path.join(tree.path, rel);
  return {
    ok: true,
    command: state.command,
    artifact: state.artifact,
    branch: state.branch,
    base: state.base,
    target: state.target,
    worktree: tree.path,
    file,
    fileRelative: rel,
    fileExists: fs.existsSync(file),
    resumed,
    session: sessionOf(ctx) ? 'bound' : 'unbound (QWEN_CODE_SESSION_ID is not set; the guard hook uses the working directory)',
    warnings,
    ...extra,
  };
}

export function startIntent(ctx, { id }) {
  const { info, config, warnings, master } = prepare(ctx);
  validateId('intent', id, config);
  const masterRef = bestRef(info.mainRepo, master);
  const branch = branchFor('intent', id);
  for (const rel of [`intents/${id}.md`, `intents/archive/${id}.md`]) {
    if (masterRef && fileAtRef(info.mainRepo, masterRef, rel)) {
      throw new UspecError(`${rel} already exists on ${master}; the intent is merged. Pick a new id, or use /uspec:update ${id}.`);
    }
  }
  const artifact = { type: 'intent', id };
  const { tree, state, resumed } = openWorkspace(ctx, {
    info, command: 'intent', artifact, branch, base: master, target: master, startRef: masterRef, warnings,
  });
  return describeStart({ ctx, state, tree, resumed, warnings, config });
}

export function startSpec(ctx, { id, intentId, base }) {
  const { info, config, warnings, master } = prepare(ctx);
  validateId('feature', id, config);
  validateId('intent', intentId, config);
  const masterRef = bestRef(info.mainRepo, master);
  const intentActive = masterRef && fileAtRef(info.mainRepo, masterRef, `intents/${intentId}.md`);
  const intentArchived = masterRef && fileAtRef(info.mainRepo, masterRef, `intents/archive/${intentId}.md`);
  if (!intentActive && !intentArchived) {
    throw new UspecError(`Intent ${intentId} was not found on ${master} (intents/${intentId}.md or intents/archive/${intentId}.md). It must be merged first.`);
  }

  const featureBranch = branchFor('feature', id);
  const specBranch = branchFor('spec', id);
  let featureCreated = false;
  if (!branchExists(info.mainRepo, featureBranch)) {
    const { choices } = listBaseChoices(info.mainRepo);
    if (!base) {
      throw new UspecError(`feature/${id} does not exist. Pass the base branch it should start from; choices: ${choices.join(', ')}.`, { choices });
    }
    if (!choices.includes(base)) {
      throw new UspecError(`"${base}" is not an allowed base. Choices: ${choices.join(', ')}.`, { choices });
    }
    const baseRef = bestRef(info.mainRepo, base);
    if (!baseRef) throw new UspecError(`Base branch ${base} does not exist.`);
    git(info.mainRepo, ['branch', '--no-track', featureBranch, baseRef]);
    featureCreated = true;
  }
  const featureRef = bestRef(info.mainRepo, featureBranch);
  if (fileAtRef(info.mainRepo, featureRef, artifactPath('spec', id))) {
    throw new UspecError(`${artifactPath('spec', id)} already exists on ${featureBranch}; the spec is merged. Use /uspec:update ${id} spec.`);
  }

  const artifact = { type: 'spec', id, intentId };
  const { tree, state, resumed } = openWorkspace(ctx, {
    info, command: 'spec', artifact, branch: specBranch, base: featureBranch, target: featureBranch,
    startRef: featureRef, warnings, extra: { archiveIntent: false },
  });
  return describeStart({
    ctx, state, tree, resumed, warnings, config,
    extra: {
      featureCreated,
      intentRef: masterRef,
      intentPath: intentActive ? `intents/${intentId}.md` : `intents/archive/${intentId}.md`,
      intentArchived: Boolean(intentArchived) && !intentActive,
      intentInWorktree: fs.existsSync(path.join(tree.path, intentActive ? `intents/${intentId}.md` : `intents/archive/${intentId}.md`)),
    },
  });
}

export function startDesign(ctx, { id }) {
  const { info, config, warnings } = prepare(ctx);
  validateId('feature', id, config);
  const featureBranch = branchFor('feature', id);
  const designBranch = branchFor('design', id);
  const featureRef = bestRef(info.mainRepo, featureBranch);
  if (!featureRef) throw new UspecError(`${featureBranch} does not exist. Run /uspec:spec first.`);
  if (!fileAtRef(info.mainRepo, featureRef, artifactPath('spec', id))) {
    throw new UspecError(`${artifactPath('spec', id)} is not on ${featureBranch}. The spec must be merged into the feature branch first.`);
  }
  if (fileAtRef(info.mainRepo, featureRef, artifactPath('design', id))) {
    throw new UspecError(`${artifactPath('design', id)} already exists on ${featureBranch}; the design is merged. Use /uspec:update ${id} design.`);
  }
  const artifact = { type: 'design', id };
  const { tree, state, resumed } = openWorkspace(ctx, {
    info, command: 'design', artifact, branch: designBranch, base: featureBranch, target: featureBranch,
    startRef: featureRef, warnings,
  });
  const abilitiesDir = path.join(tree.path, 'abilities');
  const abilities = fs.existsSync(abilitiesDir)
    ? fs.readdirSync(abilitiesDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort()
    : [];
  return describeStart({
    ctx, state, tree, resumed, warnings, config,
    extra: { specFile: path.join(tree.path, artifactPath('spec', id)), abilities },
  });
}

export function startUpdate(ctx, { id, type }) {
  const { info, config, warnings, master } = prepare(ctx);
  let artifactType = type ?? null;
  if (artifactType && !['intent', 'spec', 'design'].includes(artifactType)) {
    throw new UspecError(`Unknown artifact type "${artifactType}" (use intent, spec or design).`);
  }
  if (!artifactType) {
    // Intent and feature ids share the same default pattern, so infer the type from existing branches.
    validateId('feature', id, config);
    const has = ['intent', 'spec', 'design'].filter((t) => branchExists(info.mainRepo, branchFor(t, id)));
    if (has.length === 0) {
      throw new UspecError(`No intent/${id}, spec/${id} or design/${id} branch exists. Nothing to update.`);
    }
    if (has.length > 1) {
      throw new UspecError(`Several artifacts exist for ${id} (${has.map((t) => `${t}/${id}`).join(', ')}). Say which one to update: /uspec:update ${id} ${has.join('|')}.`);
    }
    artifactType = has[0];
  }
  validateId(artifactType === 'intent' ? 'intent' : 'feature', id, config);

  const branch = branchFor(artifactType, id);
  if (!branchExists(info.mainRepo, branch)) {
    throw new UspecError(`Branch ${branch} does not exist (it may have been merged and deleted). Nothing to update.`);
  }
  const base = artifactType === 'intent' ? master : branchFor('feature', id);
  const artifact = { type: artifactType, id };
  const { tree, state, resumed } = openWorkspace(ctx, {
    info, command: 'update', artifact, branch, base, target: base, startRef: null, warnings,
  });
  if (artifactType === 'spec') {
    const fm = parseFrontMatter(fs.existsSync(path.join(tree.path, artifactPath('spec', id))) ? fs.readFileSync(path.join(tree.path, artifactPath('spec', id)), 'utf8') : '');
    if (fm.intent) {
      state.artifact.intentId = fm.intent;
      writeState(tree.path, state);
    }
  }
  return describeStart({ ctx, state, tree, resumed, warnings, config });
}

export function status(ctx) {
  const active = findActive(ctx);
  if (!active) return { ok: true, active: false };
  return { ok: true, active: true, worktree: active.root, state: active.state };
}

export function listBases(ctx) {
  const info = repoInfo(ctx.cwd);
  const fetched = fetchAll(info.mainRepo);
  const result = listBaseChoices(info.mainRepo);
  return {
    ok: true,
    choices: result.choices,
    master: result.master,
    dev: result.dev,
    releases: result.releases,
    warnings: fetched.remote && !fetched.ok ? [`git fetch failed: ${fetched.error}`] : [],
  };
}

export function validate(ctx) {
  const { root, state } = requireActive(ctx);
  const result = validateArtifact(root, state);
  return { ok: result.ok, artifact: state.artifact, ...result };
}

// `force` is the free verification round after the user's grilling materially changed the artifact:
// it runs even when the cap is exhausted, because it reviews user-driven changes, not author/advisor spinning.
export function advisor(ctx, { reset = false, force = false } = {}) {
  const { root, state } = requireActive(ctx);
  const config = loadConfig({ env: ctx.env, repoRoot: state.mainRepo, home: ctx.home });
  const max = config.advisorRounds;
  if (reset) state.advisorRound = 0;
  else if (!force && state.advisorRound >= max) {
    return { ok: true, allowed: false, round: state.advisorRound, max };
  } else state.advisorRound += 1;
  writeState(root, state);
  return { ok: true, allowed: true, round: state.advisorRound, max, forced: force && state.advisorRound > max };
}

export function overlaps(ctx, { paths }) {
  const { root, state } = requireActive(ctx);
  if (state.artifact.type !== 'design') throw new UspecError('Overlap check applies to /uspec:design only.');
  fetchAll(root);
  return { ok: true, overlaps: findAbilityOverlaps(root, { ownId: state.artifact.id, paths }) };
}

function listFeatureSpecRefs(cwd) {
  const remote = remoteName(cwd);
  const patterns = ['refs/heads/feature/', ...(remote ? [`refs/remotes/${remote}/feature/`] : [])];
  const refs = git(cwd, ['for-each-ref', '--format=%(refname)', ...patterns]).stdout.split('\n').filter(Boolean);
  const found = [];
  const seen = new Set();
  for (const ref of refs) {
    const name = ref.replace(/^refs\/heads\//, '').replace(/^refs\/remotes\/[^/]+\//, '');
    if (seen.has(name)) continue;
    seen.add(name);
    const best = bestRef(cwd, name);
    const tree = git(cwd, ['ls-tree', '-r', '--name-only', best, '--', 'features'], { allowFail: true }).stdout;
    for (const file of tree.split('\n').filter((f) => /^features\/[^/]+\/spec\.md$/.test(f))) {
      found.push({ ref: best, branch: name, file });
    }
  }
  return found;
}

// Specs (other than the current one) whose front-matter references the given intent.
export function linkedFeatures(ctx) {
  const { root, state } = requireActive(ctx);
  if (state.artifact.type !== 'spec') throw new UspecError('Linked features apply to /uspec:spec only.');
  const intentId = state.artifact.intentId;
  const result = [];
  const featuresDir = path.join(root, 'features');
  const local = fs.existsSync(featuresDir) ? fs.readdirSync(featuresDir, { withFileTypes: true }) : [];
  for (const entry of local) {
    const file = path.join('features', entry.name, 'spec.md');
    if (!entry.isDirectory() || entry.name === state.artifact.id || !fs.existsSync(path.join(root, file))) continue;
    const fm = parseFrontMatter(fs.readFileSync(path.join(root, file), 'utf8'));
    if (fm.intent === intentId) result.push({ feature: entry.name, where: 'worktree', file });
  }
  for (const item of listFeatureSpecRefs(root)) {
    const feature = item.file.split('/')[1];
    if (feature === state.artifact.id || result.some((r) => r.feature === feature)) continue;
    const fm = parseFrontMatter(showFile(root, item.ref, item.file));
    if (fm.intent === intentId) result.push({ feature, where: item.branch, ref: item.ref, file: item.file });
  }
  return { ok: true, intentId, features: result };
}

export function archiveIntent(ctx) {
  const { root, state } = requireActive(ctx);
  if (state.artifact.type !== 'spec') throw new UspecError('Archiving applies to /uspec:spec only.');
  const id = state.artifact.intentId;
  const source = path.join(root, 'intents', `${id}.md`);
  const target = path.join(root, 'intents', 'archive', `${id}.md`);
  if (fs.existsSync(target)) return { ok: true, archived: false, note: `intents/archive/${id}.md already exists.` };
  fs.mkdirSync(path.dirname(target), { recursive: true });
  if (fs.existsSync(source)) {
    git(root, ['mv', source, target]);
    state.archiveIntent = true;
    writeState(root, state);
    return { ok: true, archived: true, from: `intents/${id}.md`, to: `intents/archive/${id}.md` };
  }
  // The feature branch was cut from a release branch that predates the intent: copy it from master.
  const master = defaultBranch(root);
  const masterRef = bestRef(root, master);
  if (!masterRef || !fileAtRef(root, masterRef, `intents/${id}.md`)) {
    throw new UspecError(`intents/${id}.md was not found on ${state.base} or ${master}; nothing to archive.`);
  }
  fs.writeFileSync(target, showFile(root, masterRef, `intents/${id}.md`));
  state.archiveIntent = true;
  writeState(root, state);
  return {
    ok: true,
    archived: true,
    copiedFrom: masterRef,
    to: `intents/archive/${id}.md`,
    note: `intents/${id}.md still exists on ${master}; delete it there when this branch reaches ${master}.`,
  };
}

export function comments(ctx) {
  const { root, state } = requireActive(ctx);
  const remote = remoteName(root);
  if (!remote) return { ok: true, fallback: 'paste', reason: 'The repository has no remote.' };
  const url = git(root, ['remote', 'get-url', remote]).stdout.trim();
  const parsed = parseRemoteUrl(url);
  const config = loadConfig({ env: ctx.env, repoRoot: state.mainRepo, home: ctx.home });
  const provider = parsed ? detectProvider(parsed.host) : null;
  const source = resolveCommentsSource({ configured: config.commentsSource, provider });
  const base = { ok: true, branch: state.branch, provider, source };
  if (!parsed || !source) {
    return { ...base, fallback: 'paste', reason: 'Cannot determine the review source; set USPEC_COMMENTS_SOURCE (gh | glab | mcp:<server>).' };
  }
  if (source.startsWith('mcp:')) {
    return { ...base, fallback: 'mcp', server: source.slice(4), reason: 'Use the configured MCP server tools to read this branch\'s open review threads.' };
  }
  try {
    const fetcher = source === 'gh' ? fetchGithubComments : fetchGitlabComments;
    const result = fetcher({ cwd: root, host: parsed.host, repoPath: parsed.path, branch: state.branch });
    return { ...base, number: result.number, url: result.url, items: result.items };
  } catch (error) {
    if (error instanceof UspecError) return { ...base, fallback: 'paste', reason: error.message };
    throw error;
  }
}

export function release(ctx) {
  const active = findActive(ctx);
  if (!active) return { ok: true, released: false };
  clearState(active.root);
  unbindWorktree(active.state.mainRepo, active.root);
  return { ok: true, released: true, worktree: active.root };
}

function pushBranch(root, remote, branch) {
  const result = git(root, ['push', '--set-upstream', remote, `refs/heads/${branch}:refs/heads/${branch}`], { allowFail: true });
  if (result.code !== 0) {
    throw new UspecError(`git push of ${branch} failed: ${(result.stderr || result.stdout).trim()}`);
  }
}

export function submit(ctx, { message }) {
  const { root, state } = requireActive(ctx);
  const summary = String(message ?? '').replace(/\s+/g, ' ').trim();
  if (!summary) throw new UspecError('A commit summary is required (--message).');
  if (/co-authored-by|generated (with|by)/i.test(summary)) throw new UspecError('The commit message must not contain attribution lines.');

  const check = validateArtifact(root, state);
  if (!check.ok) {
    throw new UspecError(`The artifact is not valid, fix it before submitting:\n- ${check.problems.join('\n- ')}`, { problems: check.problems });
  }

  const allowed = submitPatterns(state);
  const files = changedFiles(root);
  const stray = files.filter((f) => !matchesAny(f, allowed));
  if (stray.length > 0) {
    throw new UspecError(`Files outside this command's scope are changed: ${stray.join(', ')}. Revert them or move them to another branch.`, { stray });
  }

  const commitType = state.command === 'update' ? 'update' : state.artifact.type;
  const subject = `${commitType}(${state.artifact.id}): ${summary}`.slice(0, 120);
  if (files.length > 0) {
    git(root, ['add', '-A', '--', ...files]);
    const commit = git(root, ['commit', '-m', subject], { allowFail: true });
    if (commit.code !== 0) throw new UspecError(`git commit failed: ${(commit.stderr || commit.stdout).trim()}`);
  }

  const baseRef = bestRef(root, state.base);
  const ahead = baseRef ? Number(git(root, ['rev-list', '--count', `${baseRef}..HEAD`]).stdout.trim()) : 1;
  if (ahead === 0) throw new UspecError(`Nothing to submit: ${state.branch} has no commits on top of ${state.base}.`);

  const remote = remoteName(root);
  const warnings = [];
  let pushed = false;
  let link = { url: null, reason: 'The repository has no remote.' };
  if (remote) {
    if (state.base.startsWith('feature/') && localBranchExists(root, state.base) && !remoteBranchExists(root, state.base, remote)) {
      pushBranch(root, remote, state.base);
      warnings.push(`${state.base} did not exist on ${remote}; it was pushed so the review can target it.`);
    }
    pushBranch(root, remote, state.branch);
    pushed = true;
    const config = loadConfig({ env: ctx.env, repoRoot: state.mainRepo, home: ctx.home });
    const url = git(root, ['remote', 'get-url', remote]).stdout.trim();
    link = buildPrLink({ remoteUrl: url, source: state.branch, target: state.target, template: config.prLinkTemplate });
  } else {
    warnings.push('No remote configured: committed locally, nothing was pushed.');
  }

  clearState(root);
  unbindWorktree(state.mainRepo, root);
  return {
    ok: true,
    commit: subject,
    branch: state.branch,
    target: state.target,
    pushed,
    link: link.url,
    linkNote: link.url ? null : link.reason,
    reviewerRoles: REVIEWER_ROLES[state.artifact.type],
    worktree: root,
    warnings,
    nextStep: 'Open the link, create the merge request and add reviewers by the listed roles. Then end this session and start a fresh one.',
  };
}
