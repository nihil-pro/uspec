import fs from 'node:fs';
import path from 'node:path';
import { artifactPath } from './artifacts.mjs';
import { git } from './exec.mjs';
import { parseFrontMatter } from './frontmatter.mjs';

const INTENT_TYPES = new Set(['proposal', 'requirement']);

const normalizePath = (value) => String(value).trim().replace(/^\/+/, '').split('\\').join('/');

export function parseStatus(text) {
  const entries = text.split('\0').filter(Boolean);
  const files = [];
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const code = entry.slice(0, 2);
    files.push(entry.slice(3));
    if (code[0] === 'R' || code[0] === 'C' || code[1] === 'R' || code[1] === 'C') i += 1;
  }
  return files;
}

export function changedFiles(root) {
  const status = git(root, ['status', '--porcelain=v1', '-z', '--untracked-files=all']).stdout;
  return parseStatus(status);
}

// Files under abilities/ changed on this branch (committed since the base, or still in the working tree).
export function changedAbilities(root, base) {
  const set = new Set();
  const committed = git(root, ['diff', '--name-only', `${base}...HEAD`, '--', 'abilities'], { allowFail: true });
  if (committed.code === 0) committed.stdout.split('\n').filter(Boolean).forEach((f) => set.add(f));
  changedFiles(root)
    .filter((f) => f.startsWith('abilities/'))
    .forEach((f) => set.add(f));
  return [...set].sort();
}

export function validateArtifact(root, state) {
  const { type, id, intentId } = state.artifact;
  const problems = [];
  const warnings = [];
  const rel = artifactPath(type, id);
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) {
    return { ok: false, file: rel, problems: [`${rel} does not exist.`], warnings };
  }
  const text = fs.readFileSync(file, 'utf8');
  const fm = parseFrontMatter(text);
  const need = (key) => {
    const value = fm[key];
    if (value === undefined || value === '' || (Array.isArray(value) && key !== 'abilities')) {
      problems.push(`front-matter "${key}" is missing or empty in ${rel}.`);
      return false;
    }
    return true;
  };

  if (need('id') && fm.id !== id) problems.push(`front-matter id "${fm.id}" must equal "${id}".`);

  if (type === 'intent') {
    if (need('type') && !INTENT_TYPES.has(fm.type)) {
      problems.push(`front-matter type must be "proposal" or "requirement" (got "${fm.type}").`);
    }
    if (need('TLDR') && fm.TLDR.length > 200) {
      problems.push(`front-matter "TLDR" is ${fm.TLDR.length} characters; the limit is 200.`);
    }
    if (fm.type === 'requirement') {
      // The template ships this section inside an HTML comment; it must be uncommented and filled in.
      const uncommented = text.replace(/<!--[\s\S]*?-->/g, '');
      const heading = uncommented.match(/^#{1,6}[ \t]+Нормативно-правовая основа[ \t]*$/m);
      if (!heading) {
        problems.push('type=requirement requires an uncommented "## Нормативно-правовая основа" section (regulator or document, clause, deadline).');
      } else {
        const rest = uncommented.slice(heading.index + heading[0].length);
        const next = rest.search(/^#{1,6}[ \t]/m);
        const content = (next === -1 ? rest : rest.slice(0, next)).trim();
        if (!content) problems.push('the "Нормативно-правовая основа" section is empty.');
      }
    }
  } else if (type === 'spec') {
    if (need('intent') && intentId && fm.intent !== intentId) {
      problems.push(`front-matter intent "${fm.intent}" must equal "${intentId}".`);
    }
  } else if (type === 'design') {
    if (!Array.isArray(fm.abilities)) {
      problems.push('front-matter "abilities" must be a list of contract paths (use "abilities: []" when none).');
    } else {
      const declared = new Set(fm.abilities.map(normalizePath));
      const actual = new Set(changedAbilities(root, state.base));
      for (const f of actual) {
        if (!declared.has(f)) problems.push(`abilities front-matter is missing changed contract ${f}.`);
      }
      for (const f of declared) {
        if (!actual.has(f)) problems.push(`abilities front-matter lists ${f}, but it is not changed on this branch.`);
        else if (!fs.existsSync(path.join(root, f))) problems.push(`abilities front-matter lists ${f}, which does not exist.`);
      }
    }
    if (!fs.existsSync(path.join(root, artifactPath('spec', id)))) {
      warnings.push(`features/${id}/spec.md is not present in this worktree.`);
    }
  }
  return { ok: problems.length === 0, file: rel, problems, warnings };
}
