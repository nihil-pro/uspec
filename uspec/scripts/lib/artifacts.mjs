export const ARTIFACT_TYPES = ['intent', 'spec', 'design'];
export const COMMANDS = ['intent', 'spec', 'design', 'update'];

export function artifactPath(type, id) {
  switch (type) {
    case 'intent':
      return `intents/${id}.md`;
    case 'spec':
      return `features/${id}/spec.md`;
    case 'design':
      return `features/${id}/design.md`;
    default:
      throw new Error(`Unknown artifact type: ${type}`);
  }
}

export function branchFor(type, id) {
  return `${type}/${id}`;
}

// Paths (relative to the worktree root) the file tools may write while a command is active.
export function allowedPatterns(type, id) {
  switch (type) {
    case 'intent':
      return [`intents/${id}.md`];
    case 'spec':
      return [`features/${id}/spec.md`];
    case 'design':
      return [`features/${id}/design.md`, 'abilities/**'];
    default:
      return [];
  }
}

// Paths /uspec:submit accepts in the staged diff. Intent archiving is done by the helper, not by file tools.
export function submitPatterns(state) {
  const { type, id, intentId } = state.artifact;
  const patterns = allowedPatterns(type, id);
  if (type === 'spec' && state.archiveIntent && intentId) {
    patterns.push(`intents/${intentId}.md`, `intents/archive/${intentId}.md`);
  }
  return patterns;
}

export function matchesAny(relPath, patterns) {
  const rel = relPath.split('\\').join('/');
  return patterns.some((pattern) => {
    if (pattern.endsWith('/**')) return rel.startsWith(pattern.slice(0, -2));
    return rel === pattern;
  });
}

export const REVIEWER_ROLES = {
  intent: ['analyst colleague', 'customer', 'other stakeholders'],
  spec: ['analyst colleague', 'tester', 'architect, tech lead or developer'],
  design: ['analyst', 'tester', 'developers who will implement it'],
};
