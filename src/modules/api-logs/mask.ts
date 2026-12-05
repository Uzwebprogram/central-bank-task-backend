const SECRET_KEY = /pass(word)?|token|secret|cookie|authorization|csrf/i;
const MAX_DEPTH = 5;
const MAX_STRING = 500;
const MAX_ITEMS = 50;

export const HIDDEN = '[hidden]';

export function maskSecrets(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value ?? null;
  if (typeof value === 'string')
    return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value;
  if (typeof value !== 'object') return value;
  if (depth >= MAX_DEPTH) return '…';
  if (Array.isArray(value))
    return value.slice(0, MAX_ITEMS).map((item) => maskSecrets(item, depth + 1));

  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value).slice(0, MAX_ITEMS)) {
    result[key] = SECRET_KEY.test(key) ? HIDDEN : maskSecrets(item, depth + 1);
  }
  return result;
}
