import { resolveLanguage, translate } from './i18n';

describe('resolveLanguage', () => {
  it.each([
    [undefined, 'uz'],
    ['', 'uz'],
    ['ru', 'ru'],
    ['en-US,en;q=0.9', 'en'],
    ['de-DE,ru;q=0.8,en;q=0.5', 'ru'],
    ['fr', 'uz'],
    ['en;q=0.3, ru;q=0.7', 'ru'],
  ])('%s -> %s', (header, expected) => {
    expect(resolveLanguage(header)).toBe(expected);
  });
});

describe('translate', () => {
  it('finds nested keys', () => {
    expect(translate('en', 'validation.email.pattern')).toContain('Invalid email');
    expect(translate('ru', 'errors.EMAIL_TAKEN')).toContain('email');
  });

  it('returns unknown text untouched', () => {
    expect(translate('ru', 'plain text')).toBe('plain text');
  });
});
