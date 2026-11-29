import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { DEFAULTS, loadConfig, parseDotenv } from '../scripts/lib/config.mjs';
import { validateId } from '../scripts/lib/ids.mjs';
import { parseFrontMatter } from '../scripts/lib/frontmatter.mjs';
import { tmpDir } from './helpers.mjs';

const config = loadConfig({ env: {}, home: tmpDir() });

test('default pattern is uppercase letters + dash + digits, same for all artifacts', () => {
  for (const kind of ['intent', 'feature']) {
    for (const good of ['ABC-123', 'P-101', 'R-7', 'F-101', 'SPEC-1']) {
      assert.equal(validateId(kind, good, config), good);
    }
  }
});

test('default pattern rejects malformed ids', () => {
  for (const bad of ['abc-1', 'Abc-1', 'A-', 'A-1x', 'A-1-2', 'A1-2']) {
    assert.throws(() => validateId('intent', bad, config), /does not match/, bad);
    assert.throws(() => validateId('feature', bad, config), /does not match/, bad);
  }
  // these fail the path/branch safety check before the pattern is even consulted
  for (const bad of ['-1', 'A–1']) {
    assert.throws(() => validateId('intent', bad, config), /not a safe/, bad);
  }
  assert.throws(() => validateId('feature', '', config), /required/);
  assert.throws(() => validateId('feature', undefined, config), /required/);
});

test('ids that could escape paths or branch names are rejected even if the pattern allows them', () => {
  const permissive = { intentIdPattern: '.*', featureIdPattern: '.*' };
  for (const bad of ['../x', 'a/b', 'a b', '-x', 'x..y', 'x.lock', 'x.', 'a\nb', 'a;rm', 'x'.repeat(65)]) {
    assert.throws(() => validateId('feature', bad, permissive), /not a safe/, bad);
  }
  assert.equal(validateId('feature', 'feat.1_a-b', permissive), 'feat.1_a-b');
});

test('custom pattern comes from the environment', () => {
  const custom = loadConfig({ env: { USPEC_ID_PATTERN_FEATURE: '^FEAT-\\d{3}$' }, home: tmpDir() });
  assert.equal(validateId('feature', 'FEAT-001', custom), 'FEAT-001');
  assert.throws(() => validateId('feature', 'F-001', custom));
});

test('config defaults and precedence: env > repo .env > user .env', () => {
  const home = tmpDir();
  const repo = tmpDir();
  fs.mkdirSync(path.join(home, '.qwen', 'extensions', 'uspec'), { recursive: true });
  fs.writeFileSync(path.join(home, '.qwen', 'extensions', 'uspec', '.env'), 'USPEC_ADVISOR_ROUNDS=5\nUSPEC_COMMENTS_SOURCE=gh\n');
  fs.mkdirSync(path.join(repo, '.qwen'), { recursive: true });
  fs.writeFileSync(path.join(repo, '.qwen', '.env'), 'USPEC_ADVISOR_ROUNDS="4"\n');
  assert.equal(loadConfig({ env: {}, home: tmpDir() }).advisorRounds, Number(DEFAULTS.USPEC_ADVISOR_ROUNDS));
  const merged = loadConfig({ env: {}, home, repoRoot: repo });
  assert.equal(merged.advisorRounds, 4);
  assert.equal(merged.commentsSource, 'gh');
  assert.equal(loadConfig({ env: { USPEC_ADVISOR_ROUNDS: '2' }, home, repoRoot: repo }).advisorRounds, 2);
});

test('invalid regex or comments source is rejected', () => {
  assert.throws(() => loadConfig({ env: { USPEC_ID_PATTERN_INTENT: '(' }, home: tmpDir() }), /regular expression/);
  assert.throws(() => loadConfig({ env: { USPEC_COMMENTS_SOURCE: 'svn' }, home: tmpDir() }), /USPEC_COMMENTS_SOURCE/);
  assert.equal(loadConfig({ env: { USPEC_COMMENTS_SOURCE: 'mcp:gitlab' }, home: tmpDir() }).commentsSource, 'mcp:gitlab');
});

test('parseDotenv handles comments, quotes and export', () => {
  assert.deepEqual(parseDotenv('# c\nA=1\nexport B="two words"\nC=\'x\'\nbad line\n'), { A: '1', B: 'two words', C: 'x' });
});

test('parseFrontMatter reads scalars, flow lists and block lists', () => {
  const fm = parseFrontMatter('---\nid: F-1\nintent: "P-2"\nabilities:\n  - abilities/a/b.yaml\n  - abilities/c.proto\nempty: []\n---\nbody');
  assert.equal(fm.id, 'F-1');
  assert.equal(fm.intent, 'P-2');
  assert.deepEqual(fm.abilities, ['abilities/a/b.yaml', 'abilities/c.proto']);
  assert.deepEqual(fm.empty, []);
  assert.deepEqual(parseFrontMatter('no front matter'), {});
  assert.deepEqual(parseFrontMatter('---\nabilities: [a, b]\n---\n').abilities, ['a', 'b']);
});
