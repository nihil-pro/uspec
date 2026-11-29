#!/usr/bin/env node
// uspec installer: clone the repo, then run `node install.mjs`.
// 1. Installs the extension into Qwen Code from this directory.
// 2. Creates the `qwen-uspec` alias (shell rc on mac/linux, PowerShell profiles on Windows)
//    that runs qwen with the shipped prompt.md and qwen-uspec-settings.json.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { ALIAS_NAME, ensureAlias } from './scripts/lib/alias.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const promptPath = path.join(root, 'SYSTEM-PROMPT.md');
const settingsPath = path.join(root, 'qwen-uspec-settings.json');

for (const file of [path.join(root, 'qwen-extension.json'), promptPath, settingsPath]) {
  if (!fs.existsSync(file)) {
    console.error(`uspec install: missing ${file}`);
    process.exit(1);
  }
}

// 1. Install the extension (or update it when already installed).
// stdio is inherited so the Qwen consent/settings prompts stay interactive.
// On Windows the shell resolves qwen.cmd; paths are quoted manually because shell mode does not quote args.
const runQwen = (args, commandString) =>
  process.platform === 'win32'
    ? spawnSync(commandString, { stdio: 'inherit', shell: true })
    : spawnSync('qwen', args, { stdio: 'inherit' });

const list = spawnSync('qwen', ['extensions', 'list'], {
  encoding: 'utf8',
  shell: process.platform === 'win32',
});
if (list.error) {
  console.error(`uspec install: cannot run the qwen CLI (${list.error.message}). Is it installed and on PATH?`);
  process.exit(1);
}
const alreadyInstalled = /^\s*[✓✔]?\s*uspec \(/m.test(list.stdout ?? '');

let result;
if (alreadyInstalled) {
  console.log('uspec install: uspec is already installed, updating it (bump "version" in qwen-extension.json to force a re-copy)');
  result = runQwen(['extensions', 'update', 'uspec'], 'qwen extensions update uspec');
} else {
  console.log(`uspec install: qwen extensions install "${root}"`);
  result = runQwen(['extensions', 'install', root], `qwen extensions install "${root}"`);
}
if (result.error || result.status !== 0) {
  console.error(
    `uspec install: the qwen extensions command failed${result.error ? `: ${result.error.message}` : ` (exit ${result.status})`}.`,
  );
  process.exit(1);
}

// 2. Create the alias.
const results = ensureAlias({ promptPath, settingsPath });
for (const { file, action } of results) {
  console.log(`uspec install: ${action} the ${ALIAS_NAME} alias in ${file}`);
}

console.log('');
console.log('Done. Next steps:');
if (process.platform === 'win32') {
  console.log('  - Open a new PowerShell window (or dot-source your profile) and run: qwen-uspec');
} else {
  const rc = results[0].file;
  console.log(`  - Run: source ${rc}   (or open a new terminal), then run: uspec`);
}
console.log(`  - The alias reads ${promptPath} at every invocation; edit it freely.`);
console.log(`  - Put tool/MCP/skill restrictions into ${settingsPath}.`);
console.log('  - If you move or re-clone this directory, run node install.mjs again.');
