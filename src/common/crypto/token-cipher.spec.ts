import { randomBytes } from 'node:crypto';
import { randomToken, safeEqual, sha256, TokenCipher } from './token-cipher';

const key = randomBytes(32).toString('base64');

describe('TokenCipher', () => {
  const cipher = new TokenCipher(key);

  it('round-trips a value', () => {
    const encrypted = cipher.encrypt('refresh-token-value');
    expect(encrypted).toMatch(/^v1\./);
    expect(encrypted).not.toContain('refresh-token-value');
    expect(cipher.decrypt(encrypted)).toBe('refresh-token-value');
  });

  it('uses a fresh iv every time', () => {
    expect(cipher.encrypt('same')).not.toBe(cipher.encrypt('same'));
  });

  it('rejects tampered data', () => {
    const encrypted = cipher.encrypt('secret');
    const raw = Buffer.from(encrypted.slice(3), 'base64url');
    raw[raw.length - 1] = (raw[raw.length - 1] ?? 0) ^ 1;
    expect(() => cipher.decrypt(`v1.${raw.toString('base64url')}`)).toThrow();
  });

  it('rejects another key', () => {
    const other = new TokenCipher(randomBytes(32).toString('base64'));
    expect(() => other.decrypt(cipher.encrypt('secret'))).toThrow();
  });

  it('binds additional data', () => {
    const encrypted = cipher.encrypt('secret', 'session-a');
    expect(cipher.decrypt(encrypted, 'session-a')).toBe('secret');
    expect(() => cipher.decrypt(encrypted, 'session-b')).toThrow();
  });

  it('refuses short keys', () => {
    expect(() => new TokenCipher(randomBytes(16).toString('base64'))).toThrow();
  });
});

describe('helpers', () => {
  it('makes url-safe random tokens', () => {
    expect(randomToken()).toMatch(/^[\w-]{43}$/);
    expect(randomToken()).not.toBe(randomToken());
  });

  it('hashes and compares', () => {
    expect(sha256('a').equals(sha256('a'))).toBe(true);
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });
});
