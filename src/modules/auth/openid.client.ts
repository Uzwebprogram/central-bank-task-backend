import { Logger } from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import * as oidc from 'openid-client';
import type { AppConfig } from '../../config/app-config.service';
import {
  OidcError,
  type LoginChecks,
  type LogoutTokenClaims,
  type OidcClient,
  type TokenSet,
} from './oidc.client';

const BACKCHANNEL_EVENT = 'http://schemas.openid.net/event/backchannel-logout';

export class OpenIdClient implements OidcClient {
  private readonly logger = new Logger(OpenIdClient.name);
  private configPromise: Promise<oidc.Configuration> | null = null;
  private jwks: JWTVerifyGetKey | null = null;

  constructor(private readonly config: AppConfig) {}

  private get redirectUri(): string {
    return `${this.config.get('PUBLIC_URL')}/api/v1/auth/callback`;
  }

  private load(): Promise<oidc.Configuration> {
    this.configPromise ??= this.discover().catch((error: unknown) => {
      this.configPromise = null;
      throw new OidcError(`Keycloak discovery failed: ${String(error)}`);
    });
    return this.configPromise;
  }

  private async discover(): Promise<oidc.Configuration> {
    const url = `${this.config.keycloakInternalRealmUrl}/.well-known/openid-configuration`;
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const metadata = (await response.json()) as oidc.ServerMetadata;
    if (metadata.issuer !== this.config.keycloakIssuer) {
      throw new Error(
        `Unexpected issuer ${metadata.issuer}, expected ${this.config.keycloakIssuer}`,
      );
    }
    const configuration = new oidc.Configuration(
      metadata,
      this.config.get('KEYCLOAK_CLIENT_ID'),
      { id_token_signed_response_alg: 'RS256' },
      oidc.ClientSecretBasic(this.config.get('KEYCLOAK_CLIENT_SECRET')),
    );
    if (new URL(url).protocol === 'http:') {
      oidc.allowInsecureRequests(configuration);
    }
    if (metadata.jwks_uri) this.jwks = createRemoteJWKSet(new URL(metadata.jwks_uri));
    this.logger.log('Keycloak discovery loaded');
    return configuration;
  }

  async authorizationUrl(params: {
    state: string;
    nonce: string;
    codeVerifier: string;
  }): Promise<string> {
    const configuration = await this.load();
    const url = oidc.buildAuthorizationUrl(configuration, {
      redirect_uri: this.redirectUri,
      scope: 'openid email profile',
      response_type: 'code',
      state: params.state,
      nonce: params.nonce,
      code_challenge: await oidc.calculatePKCECodeChallenge(params.codeVerifier),
      code_challenge_method: 'S256',
    });
    return url.href;
  }

  async exchangeCode(callbackUrl: URL, checks: LoginChecks): Promise<TokenSet> {
    const configuration = await this.load();
    try {
      const tokens = await oidc.authorizationCodeGrant(configuration, callbackUrl, {
        pkceCodeVerifier: checks.codeVerifier,
        expectedState: checks.state,
        expectedNonce: checks.nonce,
        idTokenExpected: true,
      });
      return this.toTokenSet(tokens);
    } catch (error) {
      throw new OidcError(`Code exchange failed: ${String(error)}`);
    }
  }

  async passwordGrant(email: string, password: string): Promise<TokenSet> {
    const configuration = await this.load();
    try {
      const tokens = await oidc.genericGrantRequest(configuration, 'password', {
        username: email,
        password,
        scope: 'openid email profile',
      });
      return this.toTokenSet(tokens);
    } catch (error) {
      if (error instanceof oidc.ResponseBodyError && error.error === 'invalid_grant') {
        const disabled = /disabled/i.test(error.error_description ?? '');
        throw new OidcError('Password grant refused', false, disabled ? 'disabled' : 'invalid');
      }
      throw new OidcError(`Password grant failed: ${String(error)}`, false, 'unavailable');
    }
  }

  async refresh(refreshToken: string): Promise<TokenSet> {
    const configuration = await this.load();
    try {
      return this.toTokenSet(await oidc.refreshTokenGrant(configuration, refreshToken));
    } catch (error) {
      const invalid = error instanceof oidc.ResponseBodyError && error.error === 'invalid_grant';
      throw new OidcError(`Refresh failed: ${String(error)}`, invalid);
    }
  }

  async revoke(refreshToken: string): Promise<void> {
    const configuration = await this.load();
    await oidc.tokenRevocation(configuration, refreshToken, { token_type_hint: 'refresh_token' });
  }

  async endSessionUrl(idToken: string | undefined): Promise<string | null> {
    const configuration = await this.load();
    if (!configuration.serverMetadata().end_session_endpoint) return null;
    return oidc.buildEndSessionUrl(configuration, {
      post_logout_redirect_uri: `${this.config.get('PUBLIC_URL')}/login?logged_out=1`,
      client_id: this.config.get('KEYCLOAK_CLIENT_ID'),
      ...(idToken ? { id_token_hint: idToken } : {}),
    }).href;
  }

  async verifyLogoutToken(token: string): Promise<LogoutTokenClaims> {
    await this.load();
    if (!this.jwks) throw new OidcError('JWKS not available');
    const { payload } = await jwtVerify(token, this.jwks, {
      issuer: this.config.keycloakIssuer,
      audience: this.config.get('KEYCLOAK_CLIENT_ID'),
      maxTokenAge: '5m',
    });
    const events = payload.events as Record<string, unknown> | undefined;
    if (!events || !(BACKCHANNEL_EVENT in events) || 'nonce' in payload) {
      throw new OidcError('Not a logout token');
    }
    if (!payload.sub && !payload.sid) throw new OidcError('Logout token without sub or sid');
    return { sub: payload.sub, sid: typeof payload.sid === 'string' ? payload.sid : undefined };
  }

  private toTokenSet(
    tokens: oidc.TokenEndpointResponse & oidc.TokenEndpointResponseHelpers,
  ): TokenSet {
    const claims = tokens.claims();
    const accessClaims = decodeJwtPayload(tokens.access_token);
    const sub = claims?.sub ?? (accessClaims.sub as string | undefined);
    if (!sub || !tokens.refresh_token)
      throw new OidcError('Token response is missing sub or refresh_token');
    return {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      idToken: tokens.id_token,
      expiresIn: tokens.expires_in ?? 300,
      sub,
      sid: (claims?.sid as string | undefined) ?? (accessClaims.sid as string | undefined),
    };
  }
}

function decodeJwtPayload(token: string): Record<string, unknown> {
  try {
    return JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString()) as Record<
      string,
      unknown
    >;
  } catch {
    return {};
  }
}
