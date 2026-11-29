import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  ALIAS_NAME,
  ensureAlias,
  powerShellProfiles,
  rcFileFor,
  renderPosixBlock,
  renderPowerShellBlock,
  upsertBlock,
} from '../scripts/lib/alias.mjs';
import { tmpDir } from './helpers.mjs';

const FILES = { promptPath: '/repo/uspec/prompt.md', settingsPath: '/repo/uspec/qwen-uspec-settings.json' };

test('posix block reads the prompt at invocation time and points settings via env', () => {
  const block = renderPosixBlock(FILES);
  assert.match(block, /^# >>> uspec qwen-uspec alias >>>/);
  assert.match(block, /# <<< uspec qwen-uspec alias <<<$/);
  assert.ok(block.includes(`alias ${ALIAS_NAME}=`));
  assert.ok(block.includes('QWEN_CODE_SYSTEM_SETTINGS_PATH="/repo/uspec/qwen-uspec-settings.json"'));
  assert.ok(block.includes('--system-prompt "$(cat "/repo/uspec/prompt.md")"'));
});

test('powershell block defines a function with env and raw prompt content', () => {
  const block = renderPowerShellBlock({ promptPath: 'C:\\repo uspec\\prompt.md', settingsPath: 'C:\\repo uspec\\s.json' });
  assert.ok(block.includes(`function ${ALIAS_NAME} {`));
  assert.ok(block.includes("$env:QWEN_CODE_SYSTEM_SETTINGS_PATH = 'C:\\repo uspec\\s.json'"));
  assert.ok(block.includes("Get-Content -Raw -LiteralPath 'C:\\repo uspec\\prompt.md'"));
  assert.ok(block.includes('@args'));
});

test('powershell single quotes in paths are doubled', () => {
  const block = renderPowerShellBlock({ promptPath: "C:\\it's\\prompt.md", settingsPath: 'C:\\s.json' });
  assert.ok(block.includes("'C:\\it''s\\prompt.md'"));
});

test('rcFileFor detects the shell, with sane fallbacks', () => {
  const home = tmpDir();
  assert.equal(rcFileFor('/bin/zsh', home), path.join(home, '.zshrc'));
  assert.equal(rcFileFor('/bin/bash', home), path.join(home, '.bashrc'));
  assert.equal(rcFileFor(undefined, home), path.join(home, '.zshrc'));
  fs.writeFileSync(path.join(home, '.bashrc'), '');
  assert.equal(rcFileFor('/bin/fish', home), path.join(home, '.bashrc'));
});

test('upsertBlock adds once, keeps unchanged, updates in place, preserves other content', () => {
  const home = tmpDir();
  const rc = path.join(home, '.zshrc');
  fs.writeFileSync(rc, '# my stuff\nexport EDITOR=vim\n');
  const block = renderPosixBlock(FILES);
  assert.equal(upsertBlock(rc, block), 'added');
  let text = fs.readFileSync(rc, 'utf8');
  assert.ok(text.startsWith('# my stuff\nexport EDITOR=vim\n'));
  assert.equal(upsertBlock(rc, block), 'unchanged');
  const block2 = renderPosixBlock({ ...FILES, promptPath: '/other/prompt.md' });
  assert.equal(upsertBlock(rc, block2), 'updated');
  text = fs.readFileSync(rc, 'utf8');
  assert.ok(text.includes('/other/prompt.md'));
  assert.ok(!text.includes('/repo/uspec/prompt.md'));
  assert.ok(text.startsWith('# my stuff\nexport EDITOR=vim\n'));
  assert.equal((text.match(/>>> uspec/g) ?? []).length, 1, 'exactly one marked block');
});

test('upsertBlock creates missing files (and profile directories) and handles no trailing newline', () => {
  const home = tmpDir();
  const profile = powerShellProfiles(home)[0];
  assert.equal(upsertBlock(profile, renderPowerShellBlock(FILES)), 'added');
  assert.ok(fs.existsSync(profile));
  const rc2 = path.join(home, '.bashrc');
  fs.writeFileSync(rc2, 'no newline at end');
  upsertBlock(rc2, renderPosixBlock(FILES));
  assert.match(fs.readFileSync(rc2, 'utf8'), /no newline at end\n# >>> uspec/);
});

test('ensureAlias writes one rc file on posix and both profiles on win32', () => {
  const home = tmpDir();
  const posix = ensureAlias({ ...FILES, platform: 'linux', shell: '/bin/zsh', home });
  assert.equal(posix.length, 1);
  assert.equal(posix[0].file, path.join(home, '.zshrc'));
  const win = ensureAlias({ ...FILES, platform: 'win32', home });
  assert.equal(win.length, 2);
  for (const r of win) assert.equal(r.action, 'added');
  assert.deepEqual(ensureAlias({ ...FILES, platform: 'win32', home }).map((r) => r.action), ['unchanged', 'unchanged']);
});

test('the posix alias round-trips through a real shell and passes the prompt content', () => {
  const home = tmpDir();
  const promptPath = path.join(home, 'prompt.md');
  const settingsPath = path.join(home, 's.json');
  fs.writeFileSync(promptPath, 'PROMPT TEXT with spaces\n');
  fs.writeFileSync(settingsPath, '{}');
  const rc = path.join(home, '.zshrc');
  upsertBlock(rc, renderPosixBlock({ promptPath, settingsPath }));
  const script = [
    'shopt -s expand_aliases',
    `qwen() { printf '%s\\n' "$QWEN_CODE_SYSTEM_SETTINGS_PATH" "$@"; }`,
    `source ${rc}`,
    ALIAS_NAME,
    '',
  ].join('\n');
  const r = spawnSync('bash', ['-c', script], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const lines = r.stdout.split('\n').filter(Boolean);
  assert.equal(lines[0], settingsPath);
  assert.equal(lines[1], '--system-prompt');
  assert.equal(lines[2], 'PROMPT TEXT with spaces');
});
