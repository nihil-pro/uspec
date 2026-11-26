#!/usr/bin/env node
// Deterministic helper behind the /uspec:* commands. Prints one JSON object to stdout.
import os from 'node:os';
import process from 'node:process';
import * as commands from './lib/commands.mjs';
import { UspecError } from './lib/errors.mjs';

const USAGE = `uspec helper
  start-intent <intent-id>
  start-spec <feature-id> <intent-id> [--base <branch>]
  start-design <feature-id>
  start-update <artifact-id> [spec|design|intent]
  bases                         list allowed base branches for a new feature branch
  status                        show the active command for this session
  validate                      check the artifact front-matter
  advisor [--reset] [--force]   count an advisor round (cap: USPEC_ADVISOR_ROUNDS, default 3;
                                --force = the free post-grilling verification round)
  overlaps <path>...            other design/* branches touching the same contract files
  linked-features               other specs that reference the same intent
  archive-intent                move the intent to intents/archive (spec only)
  comments                      read open review comments of the current branch
  submit --message <summary>    validate, commit, push, print the PR/MR link
  abort                         drop the active command without committing`;

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      if (key === 'reset' || key === 'force') flags[key] = true;
      else {
        flags[key] = argv[i + 1];
        i += 1;
      }
    } else positional.push(arg);
  }
  return { positional, flags };
}

function fail(error) {
  const body = { ok: false, error: error.message };
  if (error instanceof UspecError && error.extra && Object.keys(error.extra).length > 0) Object.assign(body, error.extra);
  process.stdout.write(`${JSON.stringify(body, null, 2)}\n`);
  process.exit(1);
}

const [command, ...rest] = process.argv.slice(2);
const { positional, flags } = parseArgs(rest);
const ctx = { cwd: process.cwd(), env: process.env, home: os.homedir() };

try {
  let result;
  switch (command) {
    case 'start-intent':
      result = commands.startIntent(ctx, { id: positional[0] });
      break;
    case 'start-spec':
      result = commands.startSpec(ctx, { id: positional[0], intentId: positional[1], base: flags.base });
      break;
    case 'start-design':
      result = commands.startDesign(ctx, { id: positional[0] });
      break;
    case 'start-update':
      result = commands.startUpdate(ctx, { id: positional[0], type: positional[1] });
      break;
    case 'bases':
      result = commands.listBases(ctx);
      break;
    case 'status':
      result = commands.status(ctx);
      break;
    case 'validate':
      result = commands.validate(ctx);
      break;
    case 'advisor':
      result = commands.advisor(ctx, { reset: Boolean(flags.reset), force: Boolean(flags.force) });
      break;
    case 'overlaps':
      result = commands.overlaps(ctx, { paths: positional });
      break;
    case 'linked-features':
      result = commands.linkedFeatures(ctx);
      break;
    case 'archive-intent':
      result = commands.archiveIntent(ctx);
      break;
    case 'comments':
      result = commands.comments(ctx);
      break;
    case 'submit':
      result = commands.submit(ctx, { message: flags.message });
      break;
    case 'abort':
      result = commands.release(ctx);
      break;
    default:
      process.stderr.write(`${USAGE}\n`);
      process.exit(command ? 2 : 0);
  }
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  process.exit(result.ok === false ? 1 : 0);
} catch (error) {
  if (error instanceof UspecError || error?.name === 'StateError') fail(error);
  fail(new Error(`Unexpected failure: ${error?.stack ?? error}`));
}
