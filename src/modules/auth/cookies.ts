import type { CookieOptions } from 'express';

export function sessionCookieName(secure: boolean): string {
  return secure ? '__Host-urm_sid' : 'urm_sid';
}

export function loginCookieName(secure: boolean): string {
  return secure ? '__Host-urm_login' : 'urm_login';
}

export function sessionCookieOptions(secure: boolean, expires: Date): CookieOptions {
  return { httpOnly: true, secure, sameSite: 'strict', path: '/', expires };
}

export function loginCookieOptions(secure: boolean): CookieOptions {
  return { httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: 10 * 60_000 };
}
