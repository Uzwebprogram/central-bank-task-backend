import { safeReturnTo } from './return-to';

describe('safeReturnTo', () => {
  it.each([
    ['/users?page=2', '/users?page=2'],
    ['/payments#top', '/payments#top'],
    ['/', '/'],
  ])('keeps %s', (input, expected) => expect(safeReturnTo(input)).toBe(expected));

  it.each([
    'https://evil.com',
    '//evil.com',
    '/\\evil.com',
    '\\\\evil.com',
    'javascript:alert(1)',
    '/users\r\nSet-Cookie: x=1',
    '',
    undefined,
    42,
    `/${'a'.repeat(600)}`,
  ])('rejects %p', (input) => expect(safeReturnTo(input)).toBe('/'));
});
