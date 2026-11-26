import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { parseFrontMatter } from '../scripts/lib/frontmatter.mjs';
import { ROOT } from './helpers.mjs';

const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');
const manifest = JSON.parse(read('qwen-extension.json'));

test('manifest is valid and matches Qwen Code constraints', () => {
  assert.match(manifest.name, /^[A-Za-z0-9_.-]+$/);
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  for (const setting of manifest.settings) {
    assert.match(setting.envVar, /^USPEC_[A-Z_]+$/);
    assert.ok(setting.name && setting.description);
  }
  assert.deepEqual(
    manifest.settings.map((s) => s.envVar),
    ['USPEC_ID_PATTERN_INTENT', 'USPEC_ID_PATTERN_FEATURE', 'USPEC_PR_LINK_TEMPLATE', 'USPEC_COMMENTS_SOURCE', 'USPEC_ADVISOR_ROUNDS'],
  );
  assert.ok(!JSON.stringify(manifest).includes('${'), 'no accidental variable references in the manifest');
});

test('hooks file is valid and points at an existing script', () => {
  assert.equal(manifest.hooks, 'hooks/hooks.json');
  const hooks = JSON.parse(read('hooks', 'hooks.json')).hooks;
  const entry = hooks.PreToolUse[0];
  assert.equal(entry.matcher, '^(write_file|edit|notebook_edit)$');
  const command = entry.hooks[0].command;
  assert.match(command, /\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/guard\.mjs/);
  assert.ok(fs.existsSync(path.join(ROOT, 'scripts', 'guard.mjs')));
  const start = hooks.SessionStart[0].hooks[0].command;
  assert.match(start, /\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/install-alias\.mjs/);
  assert.ok(fs.existsSync(path.join(ROOT, 'scripts', 'install-alias.mjs')));
});

test('every command is human-only and loads an existing hidden skill', () => {
  const dir = path.join(ROOT, 'commands', 'uspec');
  const files = fs.readdirSync(dir).sort();
  assert.deepEqual(files, ['design.md', 'intent.md', 'spec.md', 'submit.md', 'update.md']);
  for (const file of files) {
    const text = fs.readFileSync(path.join(dir, file), 'utf8');
    const fm = parseFrontMatter(text);
    assert.ok(fm.description, file);
    assert.equal(fm['disable-model-invocation'], 'true', file);
    const skill = text.match(/skill `uspec:([a-z-]+)`/)?.[1];
    assert.ok(skill, `${file} names a skill`);
    const skillFile = path.join(ROOT, 'skills', skill, 'SKILL.md');
    assert.ok(fs.existsSync(skillFile), `${file} -> ${skill}`);
    const sfm = parseFrontMatter(fs.readFileSync(skillFile, 'utf8'));
    assert.equal(sfm.name, skill);
    assert.equal(sfm['user-invocable'], 'false');
  }
});

test('commands that take arguments pass them through', () => {
  for (const file of ['intent', 'spec', 'design', 'update']) {
    assert.match(read('commands', 'uspec', `${file}.md`), /\{\{args\}\}/, file);
  }
});

test('advisor and impact scan agents are read-only', () => {
  for (const name of ['uspec-advisor', 'uspec-impact-scan']) {
    const text = read('agents', `${name}.md`);
    const fm = parseFrontMatter(text);
    assert.equal(fm.name, name);
    assert.deepEqual(fm.tools, ['read_file', 'grep_search', 'glob']);
    assert.ok(!/write_file|run_shell_command|\bedit\b/.test(text.split('---')[1]), 'no write tools in frontmatter');
  }
});

test('every file the skills reference exists', () => {
  const all = fs.readdirSync(path.join(ROOT, 'skills')).flatMap((dir) => {
    const text = read('skills', dir, 'SKILL.md');
    return [...text.matchAll(/ROOT\/((?:references|templates|scripts)\/[A-Za-z0-9_.-]+)/g)].map((m) => ({ dir, rel: m[1] }));
  });
  assert.ok(all.length > 10);
  for (const { dir, rel } of all) assert.ok(fs.existsSync(path.join(ROOT, rel)), `${dir}: ${rel}`);
});

test('every helper subcommand the skills call exists', () => {
  const usage = read('scripts', 'uspec.mjs');
  const used = new Set();
  for (const dir of fs.readdirSync(path.join(ROOT, 'skills'))) {
    for (const m of read('skills', dir, 'SKILL.md').matchAll(/uspec\.mjs ([a-z-]+)/g)) used.add(m[1]);
  }
  assert.ok(used.size >= 10);
  for (const cmd of used) assert.ok(usage.includes(`case '${cmd}'`), cmd);
});

test('templates have the front-matter keys the rules promise', () => {
  assert.deepEqual(Object.keys(parseFrontMatter(read('templates', 'intent.md'))), ['id', 'type', 'title', 'tldr']);
  assert.deepEqual(Object.keys(parseFrontMatter(read('templates', 'spec.md'))), ['id', 'intent']);
  assert.deepEqual(Object.keys(parseFrontMatter(read('templates', 'design.md'))), ['id', 'abilities']);
});
