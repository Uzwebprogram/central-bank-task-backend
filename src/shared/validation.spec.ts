import { checkPassword, isValidName, PASSWORD_REGEX } from './validation';

describe('isValidName', () => {
  it.each(['Aziz', 'O‘tkir', "Ma'ruf", 'Abdul-Aziz', 'Дилноза', 'Gʻayrat'])('accepts %s', (name) => {
    expect(isValidName(name)).toBe(true);
  });

  it.each(['A', 'Aziz1', 'Aziz Karimov', '-Aziz', "Aziz'", 'Az--iz', 'a'.repeat(51), ''])(
    'rejects %s',
    (name) => {
      expect(isValidName(name)).toBe(false);
    },
  );

  it('ignores surrounding whitespace', () => {
    expect(isValidName('  Aziz  ')).toBe(true);
  });
});

describe('checkPassword', () => {
  it('passes a valid password', () => {
    expect(checkPassword('Demo@2026')).toEqual([]);
    expect(PASSWORD_REGEX.test('Demo@2026')).toBe(true);
  });

  it('reports every broken rule', () => {
    expect(checkPassword('abc')).toEqual(['length', 'uppercase', 'special']);
    expect(checkPassword('Demo 2026!')).toEqual(['noSpaces']);
    expect(checkPassword('A!' + 'a'.repeat(63))).toEqual(['length']);
  });

  it('agrees with PASSWORD_REGEX', () => {
    for (const value of ['Short!A', 'nouppercase1!', 'NoSpecial123', 'Valid#Pass1', 'Has Space!A1']) {
      expect(PASSWORD_REGEX.test(value)).toBe(checkPassword(value).length === 0);
    }
  });
});
