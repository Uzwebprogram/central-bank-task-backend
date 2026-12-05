import { HIDDEN, maskSecrets } from './mask';

describe('maskSecrets', () => {
  it('hides passwords, tokens and cookies at any depth', () => {
    expect(
      maskSecrets({
        email: 'a@bank.uz',
        password: 'Demo@2026',
        nested: { refreshToken: 'x', csrf: 'y', list: [{ newPassword: 'z', name: 'ok' }] },
      }),
    ).toEqual({
      email: 'a@bank.uz',
      password: HIDDEN,
      nested: { refreshToken: HIDDEN, csrf: HIDDEN, list: [{ newPassword: HIDDEN, name: 'ok' }] },
    });
  });

  it('cuts long strings and deep objects', () => {
    const long = 'a'.repeat(600);
    expect((maskSecrets(long) as string).length).toBe(501);
    expect(maskSecrets({ a: { b: { c: { d: { e: { f: 1 } } } } } })).toEqual({
      a: { b: { c: { d: { e: '…' } } } },
    });
  });

  it('keeps plain values', () => {
    expect(maskSecrets(undefined)).toBeNull();
    expect(maskSecrets(5)).toBe(5);
    expect(maskSecrets(['x', true])).toEqual(['x', true]);
  });
});
