#!/usr/bin/env node
// SessionStart hook: announces the exact absolute paths of this extension, so skills never guess them.
// Plain stdout on SessionStart becomes model context.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scripts = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(scripts);

// Plain text only: the runtime escapes literal <system-reminder> tags in SessionStart context,
// and wraps the whole block in <qwen:session-start-context hidden="true"> inside the system instruction.
process.stdout.write(
  [
    `Remember: The USPEC_ROOT in a path that reference a file is a placeholder! You must replace it with: ${root}.`,
    `When instruction says: run uspec helper, this means – run "node ${path.join(scripts, 'uspec.mjs')} command args" with the shell tool (it always prints one JSON object)`,
  ].join('\n') + '\n',
);
