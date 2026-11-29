import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { UspecError } from './errors.mjs';

export const EXTENSION_NAME = 'uspec';

export const DEFAULTS = Object.freeze({
  USPEC_ID_PATTERN_INTENT: '^[A-Z]+-\\d+$',
  USPEC_ID_PATTERN_FEATURE: '^[A-Z]+-\\d+$',
  USPEC_PR_LINK_TEMPLATE: '',
  USPEC_COMMENTS_SOURCE: 'auto',
  USPEC_ADVISOR_ROUNDS: '3',
});

export function parseDotenv(text) {
  const result = {};
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if (value.length >= 2 && /^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    result[match[1]] = value;
  }
  return result;
}

function readDotenv(file) {
  try {
    return parseDotenv(fs.readFileSync(file, 'utf8'));
  } catch {
    return {};
  }
}

// Qwen Code stores extension settings in the extension's .env (user scope) or the workspace .env, and does not
// necessarily export them to shell commands, so the .env files are read directly.
// Precedence, lowest first: defaults, user extension .env, ~/.qwen/.env, repo .qwen/.env, repo .env, process env.
export function loadConfig({ env = process.env, repoRoot, home = os.homedir() } = {}) {
  const sources = [
    readDotenv(path.join(home, '.qwen', 'extensions', EXTENSION_NAME, '.env')),
    readDotenv(path.join(home, '.qwen', '.env')),
    repoRoot ? readDotenv(path.join(repoRoot, '.qwen', '.env')) : {},
    repoRoot ? readDotenv(path.join(repoRoot, '.env')) : {},
    env,
  ];
  const pick = (key) => {
    let value;
    for (const source of sources) {
      if (typeof source[key] === 'string' && source[key].trim() !== '') value = source[key].trim();
    }
    return value ?? DEFAULTS[key];
  };

  const config = {
    intentIdPattern: pick('USPEC_ID_PATTERN_INTENT'),
    featureIdPattern: pick('USPEC_ID_PATTERN_FEATURE'),
    prLinkTemplate: pick('USPEC_PR_LINK_TEMPLATE'),
    commentsSource: pick('USPEC_COMMENTS_SOURCE'),
    advisorRounds: pick('USPEC_ADVISOR_ROUNDS'),
  };

  if (!/^\d+$/.test(config.advisorRounds) || Number(config.advisorRounds) < 2) {
    throw new UspecError(`USPEC_ADVISOR_ROUNDS must be an integer >= 2 (got "${config.advisorRounds}")`);
  }
  config.advisorRounds = Number(config.advisorRounds);

  for (const [key, label] of [
    ['intentIdPattern', 'USPEC_ID_PATTERN_INTENT'],
    ['featureIdPattern', 'USPEC_ID_PATTERN_FEATURE'],
  ]) {
    try {
      new RegExp(config[key]);
    } catch (error) {
      throw new UspecError(`${label} is not a valid regular expression: ${error.message}`);
    }
  }
  if (!/^(auto|gh|glab|mcp:[A-Za-z0-9_.-]+)$/.test(config.commentsSource)) {
    throw new UspecError(
      `USPEC_COMMENTS_SOURCE must be one of: auto, gh, glab, mcp:<server> (got "${config.commentsSource}")`,
    );
  }
  return config;
}
