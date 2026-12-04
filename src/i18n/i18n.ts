import { DEFAULT_LANGUAGE, DICTIONARIES, LANGUAGES, type Language } from './messages';

export function resolveLanguage(header: string | string[] | undefined): Language {
  const value = Array.isArray(header) ? header.join(',') : (header ?? '');
  const ranked = value
    .split(',')
    .map((part) => {
      const [tag = '', ...params] = part.trim().toLowerCase().split(';');
      const q = params.find((p) => p.trim().startsWith('q='));
      return { lang: tag.split('-')[0] ?? '', q: q ? Number(q.split('=')[1]) || 0 : 1 };
    })
    .filter((item) => item.lang)
    .sort((a, b) => b.q - a.q);
  const match = ranked.find((item) => (LANGUAGES as readonly string[]).includes(item.lang));
  return (match?.lang as Language | undefined) ?? DEFAULT_LANGUAGE;
}

function lookup(lang: Language, key: string): string | undefined {
  let node: unknown = DICTIONARIES[lang];
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' ? node : undefined;
}

export function translate(lang: Language, key: string): string {
  return lookup(lang, key) ?? lookup(DEFAULT_LANGUAGE, key) ?? key;
}

export { DEFAULT_LANGUAGE, LANGUAGES, type Language };
