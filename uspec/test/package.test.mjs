import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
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
  const { mcpServers, ...rest } = manifest;
  assert.ok(!JSON.stringify(rest).includes('${'), 'no accidental variable references in the manifest');
  assert.deepEqual(mcpServers, { uspec: { command: 'node', args: ['${extensionPath}/mcp-server.mjs'] } });
  assert.ok(fs.existsSync(path.join(ROOT, 'mcp-server.mjs')));
});

test('hooks file is valid and points at an existing script', () => {
  assert.equal(manifest.hooks, 'hooks/hooks.json');
  const hooks = JSON.parse(read('hooks', 'hooks.json')).hooks;
  const entry = hooks.PreToolUse[0];
  assert.equal(entry.matcher, '^(write_file|edit|notebook_edit)$');
  const command = entry.hooks[0].command;
  assert.match(command, /\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/guard\.mjs/);
  assert.ok(fs.existsSync(path.join(ROOT, 'scripts', 'guard.mjs')));
  const startHooks = hooks.SessionStart[0].hooks.map((h) => h.command);
  assert.ok(startHooks.some((c) => /\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/session-start\.mjs/.test(c)));
  assert.ok(!startHooks.some((c) => /install-alias/.test(c)), 'alias creation belongs to install.mjs, not a session hook');
  assert.ok(fs.existsSync(path.join(ROOT, 'scripts', 'session-start.mjs')));
});

test('every script passes a syntax check', () => {
  for (const rel of ['scripts/session-start.mjs', 'scripts/guard.mjs', 'scripts/uspec.mjs', 'mcp-server.mjs', 'install.mjs', 'scripts/lib/alias.mjs']) {
    const r = spawnSync(process.execPath, ['--check', path.join(ROOT, rel)], { encoding: 'utf8' });
    assert.equal(r.status, 0, `${rel}: ${r.stderr}`);
  }
});

test('the installer ships with a prompt and a valid settings file', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'prompt.md')));
  assert.ok(fs.readFileSync(path.join(ROOT, 'prompt.md'), 'utf8').trim().length > 0);
  JSON.parse(read('qwen-uspec-settings.json'));
  const installer = read('install.mjs');
  assert.ok(installer.includes("'extensions', 'install'"));
  assert.ok(installer.includes('prompt.md'));
  assert.ok(installer.includes('qwen-uspec-settings.json'));
});

test('session-start hook announces the real helper path', () => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'session-start.mjs')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.includes(ROOT), r.stdout);
  assert.ok(r.stdout.includes(path.join(ROOT, 'scripts', 'uspec.mjs')), r.stdout);
});

test('every command is human-only, self-contained, and uses announced paths', () => {
  const dir = path.join(ROOT, 'commands', 'uspec');
  const files = fs.readdirSync(dir).sort();
  assert.deepEqual(files, ['design.md', 'intent.md', 'spec.md', 'submit.md', 'update.md']);
  for (const file of files) {
    const text = fs.readFileSync(path.join(dir, file), 'utf8');
    const fm = parseFrontMatter(text);
    assert.ok(fm.description, file);
    assert.equal(fm['disable-model-invocation'], 'true', file);
    // submit only runs helper commands; the authoring commands reference extension files via USPEC_ROOT
    if (file !== 'submit.md') assert.match(text, /USPEC_ROOT/, `${file} uses USPEC_ROOT`);
    assert.ok(!/BASE/.test(text), `${file} has no BASE arithmetic`);
    assert.ok(!/`ROOT\//.test(text), `${file} has no bare ROOT paths`);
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

test('every file the commands reference exists', () => {
  const dir = path.join(ROOT, 'commands', 'uspec');
  const all = fs.readdirSync(dir).flatMap((file) => {
    const text = fs.readFileSync(path.join(dir, file), 'utf8');
    return [...text.matchAll(/USPEC_ROOT\/((?:references|templates|scripts)\/[A-Za-z0-9_.-]+)/g)].map((m) => ({ file, rel: m[1] }));
  });
  assert.ok(all.length > 10);
  for (const { file, rel } of all) assert.ok(fs.existsSync(path.join(ROOT, rel)), `${file}: ${rel}`);
});

test('every helper subcommand the commands call exists', () => {
  const usage = read('scripts', 'uspec.mjs');
  const dir = path.join(ROOT, 'commands', 'uspec');
  const used = new Set();
  for (const file of fs.readdirSync(dir)) {
    const text = fs.readFileSync(path.join(dir, file), 'utf8');
    for (const m of text.matchAll(/`((?:start-(?:intent|spec|design|update)|bases|status|validate|advisor|overlaps|linked-features|archive-intent|comments|submit|abort)\b[^`]*)`/g)) {
      used.add(m[1].split(/\s/)[0]);
    }
  }
  assert.ok(used.size >= 10);
  for (const cmd of used) assert.ok(usage.includes(`case '${cmd}'`), cmd);
});

test('templates have the front-matter keys the rules promise', () => {
  assert.deepEqual(Object.keys(parseFrontMatter(read('templates', 'intent.md'))), ['id', 'type', 'TLDR']);
  assert.deepEqual(Object.keys(parseFrontMatter(read('templates', 'spec.md'))), ['id', 'intent']);
  assert.deepEqual(Object.keys(parseFrontMatter(read('templates', 'design.md'))), ['id', 'abilities']);
});
