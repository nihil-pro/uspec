#!/usr/bin/env node
// Stdio MCP server mirroring scripts/uspec.mjs command-for-command.
// No dependencies, no build step. Speaks newline-delimited JSON-RPC 2.0 on stdin/stdout.
// The client launches it with cwd = the workspace, so commands always run inside the workspace
// even when executing scripts outside the workspace is prohibited for the shell tool.
import os from 'node:os';
import process from 'node:process';
import readline from 'node:readline';
import * as commands from './scripts/lib/commands.mjs';
import { UspecError } from './scripts/lib/errors.mjs';

const SERVER_INFO = { name: 'uspec', version: '0.1.8' };
const DEFAULT_PROTOCOL = '2025-06-18';

const ID = { type: 'string', description: 'Artifact id, e.g. ABC-123' };
const NO_ARGS = { type: 'object', properties: {}, additionalProperties: false };

// Same commands, same arguments and same JSON results as the CLI helper.
const TOOLS = {
  'start-intent': {
    description: 'Start an intent: create the branch/worktree and the intent artifact scope.',
    inputSchema: { type: 'object', properties: { id: ID }, required: ['id'], additionalProperties: false },
    run: (ctx, a) => commands.startIntent(ctx, { id: a.id }),
  },
  'start-spec': {
    description: 'Start a spec for a feature, linked to an intent.',
    inputSchema: {
      type: 'object',
      properties: {
        id: ID,
        intentId: { type: 'string', description: 'Id of the intent this spec implements' },
        base: { type: 'string', description: 'Optional base branch (see the bases tool)' },
      },
      required: ['id', 'intentId'],
      additionalProperties: false,
    },
    run: (ctx, a) => commands.startSpec(ctx, { id: a.id, intentId: a.intentId, base: a.base }),
  },
  'start-design': {
    description: 'Start a design for a feature that already has a spec.',
    inputSchema: { type: 'object', properties: { id: ID }, required: ['id'], additionalProperties: false },
    run: (ctx, a) => commands.startDesign(ctx, { id: a.id }),
  },
  'start-update': {
    description: 'Start an update of an existing artifact; type is inferred when omitted.',
    inputSchema: {
      type: 'object',
      properties: {
        id: ID,
        type: { type: 'string', enum: ['spec', 'design', 'intent'], description: 'Artifact type; inferred from branches when omitted' },
      },
      required: ['id'],
      additionalProperties: false,
    },
    run: (ctx, a) => commands.startUpdate(ctx, { id: a.id, type: a.type }),
  },
  bases: {
    description: 'List allowed base branches for a new feature branch.',
    inputSchema: NO_ARGS,
    run: (ctx) => commands.listBases(ctx),
  },
  status: {
    description: 'Show the active uspec command for this session.',
    inputSchema: NO_ARGS,
    run: (ctx) => commands.status(ctx),
  },
  validate: {
    description: 'Check the artifact front-matter of the active command.',
    inputSchema: NO_ARGS,
    run: (ctx) => commands.validate(ctx),
  },
  advisor: {
    description: 'Count an advisor round (cap: USPEC_ADVISOR_ROUNDS, default 3). force = the free post-grilling verification round.',
    inputSchema: {
      type: 'object',
      properties: {
        reset: { type: 'boolean', description: 'Reset the round counter' },
        force: { type: 'boolean', description: 'The free post-grilling verification round' },
      },
      additionalProperties: false,
    },
    run: (ctx, a) => commands.advisor(ctx, { reset: Boolean(a.reset), force: Boolean(a.force) }),
  },
  overlaps: {
    description: 'List other design/* branches touching the same contract files.',
    inputSchema: {
      type: 'object',
      properties: { paths: { type: 'array', items: { type: 'string' }, minItems: 1, description: 'Contract file paths' } },
      required: ['paths'],
      additionalProperties: false,
    },
    run: (ctx, a) => {
      // The CLI guaranteed strings via argv; JSON arguments need the same guarantee.
      if (!Array.isArray(a.paths) || a.paths.length === 0 || a.paths.some((p) => typeof p !== 'string' || p === '')) {
        throw new UspecError('paths must be a non-empty array of file path strings.');
      }
      return commands.overlaps(ctx, { paths: a.paths });
    },
  },
  'linked-features': {
    description: 'List other specs that reference the same intent.',
    inputSchema: NO_ARGS,
    run: (ctx) => commands.linkedFeatures(ctx),
  },
  'archive-intent': {
    description: 'Move the intent to intents/archive (spec only).',
    inputSchema: NO_ARGS,
    run: (ctx) => commands.archiveIntent(ctx),
  },
  comments: {
    description: 'Read open review comments of the current branch.',
    inputSchema: NO_ARGS,
    run: (ctx) => commands.comments(ctx),
  },
  submit: {
    description: 'Validate, commit, push, print the PR/MR link.',
    inputSchema: {
      type: 'object',
      properties: { message: { type: 'string', description: 'Commit summary in Russian' } },
      required: ['message'],
      additionalProperties: false,
    },
    run: (ctx, a) => commands.submit(ctx, { message: a.message }),
  },
  abort: {
    description: 'Drop the active command without committing.',
    inputSchema: NO_ARGS,
    run: (ctx) => commands.release(ctx),
  },
};

function failBody(error) {
  const body = { ok: false, error: error.message };
  if (error instanceof UspecError && error.extra && Object.keys(error.extra).length > 0) Object.assign(body, error.extra);
  return body;
}

function callTool(name, args) {
  const tool = TOOLS[name];
  if (!tool) return { rpcError: { code: -32602, message: `Unknown tool: ${name}` } };
  const missing = (tool.inputSchema.required ?? []).filter((key) => args[key] === undefined);
  let result;
  if (missing.length > 0) {
    result = { ok: false, error: `Missing required argument(s): ${missing.join(', ')}` };
  } else {
    const ctx = { cwd: process.cwd(), env: process.env, home: os.homedir() };
    try {
      result = tool.run(ctx, args);
    } catch (error) {
      result = error instanceof UspecError || error?.name === 'StateError'
        ? failBody(error)
        : failBody(new Error(`Unexpected failure: ${error?.stack ?? error}`));
    }
  }
  return {
    result: {
      content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      isError: result.ok === false,
    },
  };
}

function handle(request) {
  const { method, params } = request;
  switch (method) {
    case 'initialize':
      return {
        protocolVersion: typeof params?.protocolVersion === 'string' ? params.protocolVersion : DEFAULT_PROTOCOL,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
        instructions: 'uspec workflow helper. Tools mirror the uspec CLI commands one-for-one and return the same JSON.',
      };
    case 'ping':
      return {};
    case 'tools/list':
      return {
        tools: Object.entries(TOOLS).map(([name, tool]) => ({
          name,
          description: tool.description,
          inputSchema: tool.inputSchema,
        })),
      };
    case 'tools/call':
      return callTool(params?.name, params?.arguments ?? {});
    case 'resources/list':
      return { resources: [] };
    case 'prompts/list':
      return { prompts: [] };
    default:
      return { rpcError: { code: -32601, message: `Method not found: ${method}` } };
  }
}

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let request;
  try {
    request = JSON.parse(trimmed);
  } catch {
    send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    return;
  }
  if (request === null || typeof request !== 'object') return;
  const isRequest = request.id !== undefined && request.id !== null;
  if (!isRequest) return; // notifications (initialized, cancelled, ...) need no reply
  const outcome = handle(request);
  if (outcome.rpcError) send({ jsonrpc: '2.0', id: request.id, error: outcome.rpcError });
  else send({ jsonrpc: '2.0', id: request.id, result: outcome.result ?? outcome });
});
