export const OIDC_CLIENT = Symbol('OIDC_CLIENT');

export interface TokenSet {
  accessToken: string;
  refreshToken: string;
  idToken?: string;
  expiresIn: number;
  sub: string;
  sid?: string;
}

export interface LoginChecks {
  codeVerifier: string;
  state: string;
  nonce: string;
}

export type PasswordFailure = 'invalid' | 'disabled' | 'unavailable';

export interface LogoutTokenClaims {
  sub?: string;
  sid?: string;
}

export interface OidcClient {
  authorizationUrl(params: { state: string; nonce: string; codeVerifier: string }): Promise<string>;
  exchangeCode(callbackUrl: URL, checks: LoginChecks): Promise<TokenSet>;
  passwordGrant(email: string, password: string): Promise<TokenSet>;
  refresh(refreshToken: string): Promise<TokenSet>;
  revoke(refreshToken: string): Promise<void>;
  endSessionUrl(idToken: string | undefined): Promise<string | null>;
  verifyLogoutToken(token: string): Promise<LogoutTokenClaims>;
}

export class OidcError extends Error {
  constructor(
    message: string,
    readonly invalidGrant = false,
    readonly passwordFailure?: PasswordFailure,
  ) {
    super(message);
  }
}
