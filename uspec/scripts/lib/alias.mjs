import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const ALIAS_NAME = 'uspec';
const BEGIN = `# >>> uspec ${ALIAS_NAME} alias >>>`;
const END = `# <<< uspec ${ALIAS_NAME} alias <<<`;

const psQuote = (value) => `'${String(value).replace(/'/g, "''")}'`;
const shQuote = (value) => `'${String(value).replace(/'/g, `'\\''`)}'`;

// POSIX: the prompt file is read at invocation time, so editing prompt.md takes effect without reinstalling.
export function renderPosixBlock({ promptPath, settingsPath }) {
  const command = `QWEN_CODE_SYSTEM_SETTINGS_PATH="${settingsPath}" qwen --system-prompt "$(cat "${promptPath}")"`;
  return `${BEGIN}\nalias ${ALIAS_NAME}=${shQuote(command)}\n${END}`;
}

export function renderPowerShellBlock({ promptPath, settingsPath }) {
  return [
    BEGIN,
    `function ${ALIAS_NAME} {`,
    `  $env:QWEN_CODE_SYSTEM_SETTINGS_PATH = ${psQuote(settingsPath)}`,
    `  qwen --system-prompt (Get-Content -Raw -LiteralPath ${psQuote(promptPath)}) @args`,
    '}',
    END,
  ].join('\n');
}

export function rcFileFor(shell, home) {
  const name = path.basename(shell ?? '');
  if (name === 'zsh') return path.join(home, '.zshrc');
  if (name === 'bash') return path.join(home, '.bashrc');
  if (fs.existsSync(path.join(home, '.bashrc'))) return path.join(home, '.bashrc');
  return path.join(home, '.zshrc');
}

// Both Windows PowerShell 5.1 and PowerShell 7 profiles, so the alias works in either host.
export function powerShellProfiles(home) {
  return [
    path.join(home, 'Documents', 'WindowsPowerShell', 'Microsoft.PowerShell_profile.ps1'),
    path.join(home, 'Documents', 'PowerShell', 'Microsoft.PowerShell_profile.ps1'),
  ];
}

// Returns 'added' | 'updated' | 'unchanged'.
export function upsertBlock(filePath, block) {
  const current = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  const start = current.indexOf(BEGIN);
  const end = current.indexOf(END);
  if (start !== -1 && end !== -1 && end > start) {
    const existing = current.slice(start, end + END.length);
    if (existing === block) return 'unchanged';
    fs.writeFileSync(filePath, current.slice(0, start) + block + current.slice(end + END.length));
    return 'updated';
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const prefix = current === '' || current.endsWith('\n') ? '' : '\n';
  fs.writeFileSync(filePath, `${current}${prefix}${block}\n`);
  return 'added';
}

export function ensureAlias({ promptPath, settingsPath, platform = process.platform, shell = process.env.SHELL, home = os.homedir() }) {
  const results = [];
  if (platform === 'win32') {
    const block = renderPowerShellBlock({ promptPath, settingsPath });
    for (const profile of powerShellProfiles(home)) {
      results.push({ file: profile, action: upsertBlock(profile, block) });
    }
  } else {
    const block = renderPosixBlock({ promptPath, settingsPath });
    const rc = rcFileFor(shell, home);
    results.push({ file: rc, action: upsertBlock(rc, block) });
  }
  return results;
}
