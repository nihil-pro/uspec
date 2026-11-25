import { UspecError } from './errors.mjs';

// IDs end up in branch names and file paths, so this check applies regardless of the configurable pattern.
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export function validateId(kind, id, config) {
  if (typeof id !== 'string' || id === '') {
    throw new UspecError(`The ${kind} id is required.`);
  }
  if (!SAFE_ID.test(id) || id.includes('..') || id.endsWith('.') || id.endsWith('.lock')) {
    throw new UspecError(`"${id}" is not a safe ${kind} id (letters, digits, ".", "_", "-" only; up to 64 characters).`);
  }
  const pattern = kind === 'intent' ? config.intentIdPattern : config.featureIdPattern;
  if (!new RegExp(pattern).test(id)) {
    throw new UspecError(`The ${kind} id "${id}" does not match the configured pattern ${pattern}.`);
  }
  return id;
}

export function isSafeId(id) {
  return typeof id === 'string' && SAFE_ID.test(id) && !id.includes('..') && !id.endsWith('.') && !id.endsWith('.lock');
}

export function suggestIntentType(id) {
  if (/^P/i.test(id)) return 'proposal';
  if (/^R/i.test(id)) return 'requirement';
  return null;
}
