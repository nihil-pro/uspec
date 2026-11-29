import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { commitAll, git, helper, makeRepo, write } from './helpers.mjs';

const INTENT = `---
id: P-1
type: proposal
TLDR: Cut onboarding time for new clients.
---

# Faster onboarding

## Value and measurement

| Metric | Baseline | Target | Measured when / how |
| --- | --- | --- | --- |
| Onboarding days | 10 | 3 | Q4, CRM report |
`;

const SPEC = `---
id: F-1
intent: P-1
---

# Onboarding

## Scenarios

### #1 Welcome
- **Когда** client registers
- **Тогда** client sees a welcome message
`;

const DESIGN = (abilities) => `---
id: F-1
abilities:
${abilities.map((a) => `  - ${a}`).join('\n')}
---

# Design
`;

function mergeIntoMaster(work, intentBranch) {
  git(work, 'checkout', '-q', 'master');
  git(work, 'merge', '-q', '--no-ff', '-m', `merge ${intentBranch}`, intentBranch);
  git(work, 'push', '-q', 'origin', 'master');
}

test('intent: start -> write -> validate -> submit -> merge', () => {
  const { work, remote } = makeRepo();

  const bad = helper(work, ['start-intent', 'x-1']);
  assert.equal(bad.code, 1);
  assert.match(bad.json.error, /does not match/);

  const start = helper(work, ['start-intent', 'P-1']);
  assert.equal(start.code, 0, start.raw);
  assert.equal(start.json.branch, 'intent/P-1');
  assert.equal(start.json.target, 'master');
  assert.ok(start.json.worktree.endsWith(path.join('.qwen', 'worktrees', 'intent-P-1')));
  assert.equal(start.json.fileExists, false);
  assert.equal(git(work, 'branch', '--show-current'), 'master', 'main checkout is untouched');

  const status = helper(work, ['status']);
  assert.equal(status.json.active, true);
  assert.equal(status.json.state.artifact.id, 'P-1');

  const second = helper(work, ['start-intent', 'P-2']);
  assert.equal(second.code, 1, 'one active command per session');
  assert.match(second.json.error, /already active/);

  const invalid = helper(work, ['validate']);
  assert.equal(invalid.json.ok, false);

  write(start.json.file, INTENT.replace('TLDR: Cut onboarding time for new clients.\n', ''));
  assert.equal(helper(work, ['validate']).json.ok, false, 'missing TLDR');
  write(start.json.file, INTENT.replace('TLDR: Cut onboarding time for new clients.', 'tldr: lowercase is not the key'));
  assert.equal(helper(work, ['validate']).json.ok, false, 'lowercase tldr is not accepted');
  write(start.json.file, INTENT.replace('TLDR: Cut onboarding time for new clients.', `TLDR: ${'x'.repeat(201)}`));
  assert.match(helper(work, ['validate']).json.problems.join(' '), /limit is 200/);
  write(start.json.file, INTENT);
  const valid = helper(work, ['validate']);
  assert.equal(valid.json.ok, true, valid.raw);

  const sub = helper(work, ['submit', '--message', 'add onboarding proposal']);
  assert.equal(sub.code, 0, sub.raw);
  assert.equal(sub.json.commit, 'intent(P-1): add onboarding proposal');
  assert.equal(sub.json.pushed, true);
  assert.deepEqual(sub.json.reviewerRoles, ['analyst colleague', 'customer', 'other stakeholders']);
  assert.equal(sub.json.link, null);
  assert.match(sub.json.linkNote, /Cannot parse/);
  assert.match(git(remote, 'branch', '--list', 'intent/P-1'), /intent\/P-1/);
  assert.equal(helper(work, ['status']).json.active, false);
  assert.ok(!fs.existsSync(path.join(start.json.worktree, '.uspec', 'state.json')));

  // a merged intent id cannot be reused
  mergeIntoMaster(work, 'intent/P-1');
  const reuse = helper(work, ['start-intent', 'P-1']);
  assert.equal(reuse.code, 1);
  assert.match(reuse.json.error, /already exists on master/);
});

test('intent: a worktree is busy for a different command; a draft without an active command is a hard stop', () => {
  const { work } = makeRepo();
  const a = helper(work, ['start-intent', 'P-5'], { session: 'A' });
  assert.equal(a.code, 0, a.raw);
  write(a.json.file, INTENT.replace(/P-1/g, 'P-5'));

  // another session takes over an interrupted command on the same artifact, with a warning
  const b = helper(work, ['start-intent', 'P-5'], { session: 'B' });
  assert.equal(b.code, 0, b.raw);
  assert.equal(b.json.resumed, true);
  assert.equal(b.json.fileExists, true);
  assert.match(b.json.warnings.join(' '), /another session \(A\)/);

  // a different command cannot take the same worktree
  const other = helper(work, ['start-update', 'P-5'], { session: 'C' });
  assert.equal(other.code, 1);
  assert.match(other.json.error, /busy/);

  // once released, the uncommitted draft blocks reuse (never silently overwritten)
  helper(work, ['abort'], { session: 'B' });
  const d = helper(work, ['start-intent', 'P-5'], { session: 'D' });
  assert.equal(d.code, 1);
  assert.match(d.json.error, /uncommitted changes/);
});

test('intent: resuming the same command in the same worktree keeps the draft', () => {
  const { work } = makeRepo();
  const a = helper(work, ['start-intent', 'P-6'], { session: 'A' });
  write(a.json.file, INTENT.replace(/P-1/g, 'P-6'));
  const again = helper(work, ['start-intent', 'P-6'], { session: 'A' });
  // the session already has an active command, so a re-run is refused until it is released
  assert.equal(again.code, 1);
  assert.match(again.json.error, /already active/);
});

function setupMergedIntent(work) {
  const start = helper(work, ['start-intent', 'P-1']);
  write(start.json.file, INTENT);
  assert.equal(helper(work, ['submit', '--message', 'add proposal']).code, 0);
  mergeIntoMaster(work, 'intent/P-1');
}

test('spec: needs a merged intent, asks for a base, creates feature + spec branches, archives, submits to feature', () => {
  const { work, remote } = makeRepo();

  const early = helper(work, ['start-spec', 'F-1', 'P-1']);
  assert.equal(early.code, 1);
  assert.match(early.json.error, /Intent P-1 was not found/);

  setupMergedIntent(work);

  const noBase = helper(work, ['start-spec', 'F-1', 'P-1']);
  assert.equal(noBase.code, 1);
  assert.deepEqual(noBase.json.choices, ['master']);

  const wrongBase = helper(work, ['start-spec', 'F-1', 'P-1', '--base', 'nope']);
  assert.equal(wrongBase.code, 1);
  assert.match(wrongBase.json.error, /not an allowed base/);

  const start = helper(work, ['start-spec', 'F-1', 'P-1', '--base', 'master']);
  assert.equal(start.code, 0, start.raw);
  assert.equal(start.json.featureCreated, true);
  assert.equal(start.json.branch, 'spec/F-1');
  assert.equal(start.json.target, 'feature/F-1');
  assert.equal(start.json.intentInWorktree, true);
  assert.equal(start.json.intentPath, 'intents/P-1.md');

  write(start.json.file, SPEC);
  assert.equal(helper(work, ['validate']).json.ok, true);

  const lf = helper(work, ['linked-features']);
  assert.deepEqual(lf.json.features, []);

  const arch = helper(work, ['archive-intent']);
  assert.equal(arch.json.archived, true);
  assert.ok(fs.existsSync(path.join(start.json.worktree, 'intents', 'archive', 'P-1.md')));
  assert.ok(!fs.existsSync(path.join(start.json.worktree, 'intents', 'P-1.md')));

  const adv = [helper(work, ['advisor']), helper(work, ['advisor']), helper(work, ['advisor']), helper(work, ['advisor'])];
  assert.deepEqual(adv.map((r) => r.json.allowed), [true, true, true, false]);
  assert.equal(helper(work, ['advisor', '--reset']).json.round, 0);

  const sub = helper(work, ['submit', '--message', 'add scenarios']);
  assert.equal(sub.code, 0, sub.raw);
  assert.equal(sub.json.commit, 'spec(F-1): add scenarios');
  assert.equal(sub.json.target, 'feature/F-1');
  assert.match(sub.json.warnings.join(' '), /feature\/F-1 did not exist/);
  assert.match(git(remote, 'branch', '--list', 'feature/F-1'), /feature\/F-1/);
  assert.match(git(remote, 'branch', '--list', 'spec/F-1'), /spec\/F-1/);
  const diff = git(work, 'diff', '--name-status', 'feature/F-1', 'spec/F-1');
  assert.match(diff, /A\tfeatures\/F-1\/spec\.md/);
  assert.match(diff, /R\d+\tintents\/P-1\.md\tintents\/archive\/P-1\.md/);
});

test('requirement intent must have an uncommented, filled regulatory section', () => {
  const { work } = makeRepo();
  const start = helper(work, ['start-intent', 'R-1']);
  assert.equal(start.code, 0, start.raw);
  const base = INTENT.replace('id: P-1', 'id: R-1').replace('type: proposal', 'type: requirement');
  const section = '## Нормативно-правовая основа\nРегулятор X, пункт 1.2, срок 2027-01-01.\n';

  write(start.json.file, base);
  let v = helper(work, ['validate']);
  assert.equal(v.json.ok, false, 'missing section');
  assert.match(v.json.problems.join(' '), /Нормативно-правовая основа/);

  write(start.json.file, `${base}\n<!--- Uncomment it if type=requirement\n${section}-->\n`);
  v = helper(work, ['validate']);
  assert.equal(v.json.ok, false, 'commented-out section does not count');

  write(start.json.file, `${base}\n## Нормативно-правовая основа\n\n## Вне рамок\n- x\n`);
  v = helper(work, ['validate']);
  assert.equal(v.json.ok, false, 'empty section');
  assert.match(v.json.problems.join(' '), /empty/);

  write(start.json.file, `${base}\n${section}`);
  v = helper(work, ['validate']);
  assert.equal(v.json.ok, true, v.raw);

  // a proposal is not required to have the section
  helper(work, ['abort']);
  const p = helper(work, ['start-intent', 'P-2']);
  assert.equal(p.code, 0, p.raw);
  write(p.json.file, INTENT.replace('id: P-1', 'id: P-2'));
  assert.equal(helper(work, ['validate']).json.ok, true);
});

test('advisor cap is configurable; --force grants the free post-grilling round', () => {
  const { work } = makeRepo();
  const start = helper(work, ['start-intent', 'P-7'], { env: { USPEC_ADVISOR_ROUNDS: '2' } });
  assert.equal(start.code, 0, start.raw);
  const env = { USPEC_ADVISOR_ROUNDS: '2' };
  const r1 = helper(work, ['advisor'], { env });
  assert.equal(r1.json.allowed, true);
  assert.equal(r1.json.max, 2);
  assert.equal(helper(work, ['advisor'], { env }).json.allowed, true);
  const r3 = helper(work, ['advisor'], { env });
  assert.equal(r3.json.allowed, false);
  const forced = helper(work, ['advisor', '--force'], { env });
  assert.equal(forced.json.allowed, true);
  assert.equal(forced.json.round, 3);
  assert.equal(forced.json.forced, true);
  assert.equal(helper(work, ['advisor'], { env }).json.allowed, false, 'force does not raise the cap');
  assert.equal(helper(work, ['advisor', '--reset'], { env }).json.round, 0);
  assert.equal(helper(work, ['advisor'], { env: { USPEC_ADVISOR_ROUNDS: '1' } }).code, 1, 'below the minimum of 2 rejected');
  assert.equal(helper(work, ['advisor'], { env: { USPEC_ADVISOR_ROUNDS: '0' } }).code, 1, 'invalid cap rejected');
});

test('spec: front-matter intent must match the argument', () => {
  const { work } = makeRepo();
  setupMergedIntent(work);
  const start = helper(work, ['start-spec', 'F-2', 'P-1', '--base', 'master']);
  write(start.json.file, SPEC.replace('id: F-1', 'id: F-2').replace('intent: P-1', 'intent: P-9'));
  const v = helper(work, ['validate']);
  assert.equal(v.json.ok, false);
  assert.match(v.json.problems.join('\n'), /intent "P-9" must equal "P-1"/);
});

test('spec: submit refuses files outside the command scope', () => {
  const { work } = makeRepo();
  setupMergedIntent(work);
  const start = helper(work, ['start-spec', 'F-3', 'P-1', '--base', 'master']);
  write(start.json.file, SPEC.replace('id: F-1', 'id: F-3'));
  write(path.join(start.json.worktree, 'notes.txt'), 'stray');
  const sub = helper(work, ['submit', '--message', 'x']);
  assert.equal(sub.code, 1);
  assert.match(sub.json.error, /outside this command's scope are changed: notes\.txt/);
});

test('design: needs the spec on the feature branch; abilities must match the front-matter', () => {
  const { work, remote } = makeRepo();
  setupMergedIntent(work);

  const noFeature = helper(work, ['start-design', 'F-1']);
  assert.equal(noFeature.code, 1);
  assert.match(noFeature.json.error, /feature\/F-1 does not exist/);

  const s = helper(work, ['start-spec', 'F-1', 'P-1', '--base', 'master']);
  write(s.json.file, SPEC);
  assert.equal(helper(work, ['submit', '--message', 'spec']).code, 0);

  const noSpec = helper(work, ['start-design', 'F-1']);
  assert.equal(noSpec.code, 1);
  assert.match(noSpec.json.error, /spec\.md is not on feature\/F-1/);

  // the spec review is approved: merge spec/F-1 into feature/F-1
  git(work, 'checkout', '-q', 'feature/F-1');
  git(work, 'merge', '-q', '--no-ff', '-m', 'merge spec', 'spec/F-1');
  git(work, 'push', '-q', 'origin', 'feature/F-1');
  git(work, 'checkout', '-q', 'master');

  const d = helper(work, ['start-design', 'F-1']);
  assert.equal(d.code, 0, d.raw);
  assert.equal(d.json.branch, 'design/F-1');
  assert.equal(d.json.target, 'feature/F-1');
  assert.deepEqual(d.json.abilities, []);

  const contract = path.join(d.json.worktree, 'abilities', 'orders', 'orders.openapi.yaml');
  write(contract, 'openapi: 3.0.0\n');
  write(d.json.file, DESIGN([]));
  const mismatch = helper(work, ['validate']);
  assert.equal(mismatch.json.ok, false);
  assert.match(mismatch.json.problems.join('\n'), /missing changed contract abilities\/orders\/orders\.openapi\.yaml/);

  write(d.json.file, DESIGN(['abilities/orders/orders.openapi.yaml']));
  assert.equal(helper(work, ['validate']).json.ok, true);

  const ov = helper(work, ['overlaps', 'abilities/orders/orders.openapi.yaml']);
  assert.deepEqual(ov.json.overlaps, []);

  const sub = helper(work, ['submit', '--message', 'design']);
  assert.equal(sub.code, 0, sub.raw);
  assert.equal(sub.json.commit, 'design(F-1): design');
  assert.match(git(remote, 'branch', '--list', 'design/F-1'), /design\/F-1/);
});

test('design overlap: another open design branch touching the same contract is reported', () => {
  const { work } = makeRepo();
  setupMergedIntent(work);
  const s = helper(work, ['start-spec', 'F-1', 'P-1', '--base', 'master']);
  write(s.json.file, SPEC);
  helper(work, ['submit', '--message', 'spec']);
  git(work, 'checkout', '-q', 'feature/F-1');
  git(work, 'merge', '-q', '--no-ff', '-m', 'merge spec', 'spec/F-1');
  // a second feature with its own design branch that already changes the contract
  git(work, 'checkout', '-q', '-b', 'feature/F-2', 'master');
  write(path.join(work, 'features/F-2/spec.md'), SPEC.replace('F-1', 'F-2'));
  commitAll(work, 'spec F-2');
  git(work, 'checkout', '-q', '-b', 'design/F-2');
  write(path.join(work, 'abilities/orders/orders.openapi.yaml'), 'openapi: 3.0.0\n');
  commitAll(work, 'design F-2');
  git(work, 'checkout', '-q', 'master');
  git(work, 'push', '-q', 'origin', '--all');

  const d = helper(work, ['start-design', 'F-1']);
  assert.equal(d.code, 0, d.raw);
  const ov = helper(work, ['overlaps', 'abilities/orders/orders.openapi.yaml', 'abilities/other.yaml']);
  assert.equal(ov.json.overlaps.length, 1);
  assert.equal(ov.json.overlaps[0].branch, 'design/F-2');
  assert.deepEqual(ov.json.overlaps[0].overlapping, ['abilities/orders/orders.openapi.yaml']);
});

test('update: reuses the artifact worktree, infers the type, and falls back to paste without a PR tool', () => {
  const { work } = makeRepo();
  setupMergedIntent(work);
  const s = helper(work, ['start-spec', 'F-1', 'P-1', '--base', 'master']);
  write(s.json.file, SPEC);
  helper(work, ['submit', '--message', 'spec']);

  const u = helper(work, ['start-update', 'F-1']);
  assert.equal(u.code, 0, u.raw);
  assert.equal(u.json.branch, 'spec/F-1');
  assert.equal(u.json.artifact.type, 'spec');
  assert.equal(u.json.artifact.intentId, 'P-1');
  assert.equal(u.json.resumed, true);
  assert.equal(u.json.fileExists, true);
  assert.equal(git(work, 'branch', '--show-current'), 'master', 'main checkout stays put');

  const c = helper(work, ['comments']);
  assert.equal(c.code, 0, c.raw);
  assert.equal(c.json.fallback, 'paste');

  write(u.json.file, `${SPEC}\n## Extra\n`);
  const sub = helper(work, ['submit', '--message', 'address remarks']);
  assert.equal(sub.code, 0, sub.raw);
  assert.equal(sub.json.commit, 'update(F-1): address remarks');
});

test('update: ambiguous or unknown artifacts are reported', () => {
  const { work } = makeRepo();
  assert.match(helper(work, ['start-update', 'F-9']).json.error, /Nothing to update/);
  assert.match(helper(work, ['start-update', 'P-9']).json.error, /Nothing to update/);
  assert.match(helper(work, ['start-update', 'F-9', 'weird']).json.error, /Unknown artifact type/);
});

test('update: with a shared id pattern the type is inferred from branches', () => {
  const { work } = makeRepo();
  git(work, 'branch', 'intent/ABC-1');
  git(work, 'branch', 'spec/ABC-1');
  git(work, 'branch', 'intent/ABC-2');
  const ambiguous = helper(work, ['start-update', 'ABC-1']);
  assert.equal(ambiguous.code, 1);
  assert.match(ambiguous.json.error, /Several artifacts exist for ABC-1/);
  assert.match(ambiguous.json.error, /intent\|spec/);
  const inferred = helper(work, ['start-update', 'ABC-2']);
  assert.equal(inferred.code, 0, inferred.raw);
  assert.equal(inferred.json.artifact.type, 'intent');
  assert.equal(inferred.json.branch, 'intent/ABC-2');
});

test('without a remote the commit stays local and says so', () => {
  const { work } = makeRepo({ withRemote: false });
  const start = helper(work, ['start-intent', 'P-1']);
  assert.equal(start.code, 0, start.raw);
  assert.match(start.json.warnings.join(' '), /no remote/);
  write(start.json.file, INTENT);
  const sub = helper(work, ['submit', '--message', 'local only']);
  assert.equal(sub.code, 0, sub.raw);
  assert.equal(sub.json.pushed, false);
  assert.match(sub.json.warnings.join(' '), /No remote configured/);
});

test('GitHub remote produces a compare link', () => {
  const { work } = makeRepo();
  git(work, 'remote', 'set-url', '--push', 'origin', work.replace(/\/work$/, '/remote.git'));
  git(work, 'remote', 'set-url', 'origin', 'git@github.com:acme/specs.git');
  git(work, 'remote', 'set-url', '--push', 'origin', work.replace(/\/work$/, '/remote.git'));
  const start = helper(work, ['start-intent', 'P-1'], { env: { GIT_SSH_COMMAND: 'false' } });
  assert.equal(start.code, 0, start.raw);
  write(start.json.file, INTENT);
  const sub = helper(work, ['submit', '--message', 'link'], { env: { GIT_SSH_COMMAND: 'false' } });
  assert.equal(sub.code, 0, sub.raw);
  assert.equal(sub.json.link, 'https://github.com/acme/specs/compare/master...intent%2FP-1?expand=1');
});

test('abort releases the session without touching the branch', () => {
  const { work } = makeRepo();
  const start = helper(work, ['start-intent', 'P-1']);
  assert.equal(helper(work, ['abort']).json.released, true);
  assert.equal(helper(work, ['status']).json.active, false);
  assert.ok(fs.existsSync(start.json.worktree));
  assert.equal(helper(work, ['abort']).json.released, false);
});

test('commands that need an active command say so', () => {
  const { work } = makeRepo();
  for (const cmd of ['validate', 'advisor', 'comments', 'linked-features', 'archive-intent']) {
    const r = helper(work, [cmd]);
    assert.equal(r.code, 1, cmd);
    assert.match(r.json.error, /No uspec command is active/, cmd);
  }
  assert.match(helper(work, ['submit', '--message', 'x']).json.error, /No uspec command is active/);
});

test('submit rejects an empty message and attribution lines', () => {
  const { work } = makeRepo();
  const start = helper(work, ['start-intent', 'P-1']);
  write(start.json.file, INTENT);
  assert.match(helper(work, ['submit']).json.error, /summary is required/);
  assert.match(helper(work, ['submit', '--message', 'x Co-authored-by: bot']).json.error, /attribution/);
});

test('guard blocks writes outside the artifact while a command is active (via the real hook script)', async () => {
  const { runGuard } = await import('./helpers.mjs');
  const { work } = makeRepo();
  const start = helper(work, ['start-intent', 'P-1'], { session: 'guard-s' });
  const blocked = runGuard({
    session_id: 'guard-s', cwd: work, tool_name: 'write_file',
    tool_input: { file_path: path.join(work, 'README.md'), content: 'x' },
  });
  assert.equal(blocked.json.hookSpecificOutput.permissionDecision, 'deny');
  const allowed = runGuard({
    session_id: 'guard-s', cwd: work, tool_name: 'write_file',
    tool_input: { file_path: start.json.file, content: 'x' },
  });
  assert.equal(allowed.json, null);
});
