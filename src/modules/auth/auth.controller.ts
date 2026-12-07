import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Logger,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiExcludeEndpoint, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import * as oidc from 'openid-client';
import { CurrentSession, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { TokenCipher } from '../../common/crypto/token-cipher';
import { AppException } from '../../common/errors/app.exception';
import {
  ApiErrors,
  ApiOkEnvelope,
  SESSION_ERRORS,
  SessionAuth,
  WRITE_ERRORS,
  WriteAuth,
} from '../../common/swagger/api-response.decorator';
import { ErrorCode as E } from '../../shared';
import { AppConfig } from '../../config/app-config.service';
import type { Sql } from '../../database/create-sql';
import { SQL } from '../../database/database.constants';
import { ErrorCode, isRoleCode, type SessionInfo } from '../../shared';
import { AuditService } from '../audit/audit.service';
import {
  loginCookieName,
  loginCookieOptions,
  sessionCookieName,
  sessionCookieOptions,
} from './cookies';
import { assertSameOrigin } from './auth.guard';
import { LoginDto } from './login.dto';
import {
  ActiveSessionDto,
  LogoutResultDto,
  RevokedSessionsDto,
  SessionInfoDto,
} from './auth-response.dto';
import { OIDC_CLIENT, OidcError, type OidcClient, type TokenSet } from './oidc.client';
import { safeReturnTo } from './return-to';
import { SessionsService, TOKEN_CIPHER, type SessionContext } from './sessions.service';

interface LoginTransaction {
  state: string;
  nonce: string;
  codeVerifier: string;
  returnTo: string;
  createdAt: number;
}

const LOGIN_TTL_MS = 10 * 60_000;

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);
  private readonly secure: boolean;

  constructor(
    private readonly config: AppConfig,
    private readonly sessions: SessionsService,
    private readonly audit: AuditService,
    @Inject(OIDC_CLIENT) private readonly oidc: OidcClient,
    @Inject(TOKEN_CIPHER) private readonly cipher: TokenCipher,
    @Inject(SQL) private readonly sql: Sql,
  ) {
    this.secure = config.get('COOKIE_SECURE');
  }

  private async findLoginUser(keycloakId: string) {
    const [user] = await this.sql<
      {
        id: string;
        firstName: string;
        lastName: string;
        email: string;
        isActive: boolean;
        lastLoginAt: Date | null;
      }[]
    >`
      SELECT id, first_name, last_name, email::text, is_active, last_login_at FROM users
      WHERE keycloak_id = ${keycloakId} AND deleted_at IS NULL`;
    return user;
  }

  private async openSession(
    user: { id: string; lastLoginAt: Date | null },
    tokens: TokenSet,
    req: Request,
    res: Response,
  ): Promise<{ csrfToken: string; expiresAt: Date }> {
    const previous = (req.cookies as Record<string, string | undefined> | undefined)?.[
      sessionCookieName(this.secure)
    ];
    if (previous) {
      const old = await this.sessions.find(previous);
      if (old) await this.sessions.delete(old.idHash);
    }
    await this.sql`UPDATE users SET last_login_at = now() WHERE id = ${user.id}`;
    const { sid, csrfToken, expiresAt } = await this.sessions.create({
      userId: user.id,
      tokens,
      ip: req.ip ?? null,
      userAgent: req.headers['user-agent'] ?? null,
      previousLoginAt: user.lastLoginAt,
    });
    await this.audit.recordSafe({
      actorId: user.id,
      action: 'auth.login',
      entity: 'session',
      ip: req.ip,
    });
    res.cookie(sessionCookieName(this.secure), sid, sessionCookieOptions(this.secure, expiresAt));
    return { csrfToken, expiresAt };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Sign in with email and password',
    description:
      'Sets the __Host-urm_sid session cookie (HttpOnly). Keep csrfToken for writes. ' +
      'Limited to 10 attempts a minute.',
  })
  @ApiOkEnvelope(SessionInfoDto, { description: 'Signed in; Set-Cookie: __Host-urm_sid=...' })
  @ApiErrors(
    '/api/v1/auth/login',
    E.VALIDATION_ERROR,
    E.INVALID_CREDENTIALS,
    E.CSRF_INVALID,
    E.USER_BLOCKED,
    E.TOO_MANY_REQUESTS,
    E.IDENTITY_PROVIDER_ERROR,
  )
  @Post('login')
  @HttpCode(200)
  async passwordLogin(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessionInfo> {
    assertSameOrigin(req, new URL(this.config.get('PUBLIC_URL')).origin);

    let tokens: TokenSet;
    try {
      tokens = await this.oidc.passwordGrant(dto.email, dto.password);
    } catch (error) {
      if (error instanceof OidcError && error.passwordFailure === 'invalid') {
        throw new AppException(ErrorCode.INVALID_CREDENTIALS);
      }
      if (error instanceof OidcError && error.passwordFailure === 'disabled') {
        throw new AppException(ErrorCode.USER_BLOCKED);
      }
      this.logger.error({ err: error }, 'Password login failed');
      throw new AppException(ErrorCode.IDENTITY_PROVIDER_ERROR);
    }

    const user = await this.findLoginUser(tokens.sub);
    if (!user || !user.isActive) {
      await this.oidc.revoke(tokens.refreshToken).catch(() => undefined);
      throw new AppException(user ? ErrorCode.USER_BLOCKED : ErrorCode.INVALID_CREDENTIALS);
    }

    const session = await this.openSession(user, tokens, req, res);
    const [roles] = await this.sql<{ codes: string[] }[]>`
      SELECT COALESCE(array_agg(r.code ORDER BY r.id), '{}') AS codes
      FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ${user.id}`;
    return {
      user: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        roles: (roles?.codes ?? []).filter(isRoleCode),
        lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
      },
      csrfToken: session.csrfToken,
      expiresAt: session.expiresAt.toISOString(),
    };
  }

  private loginPage(error?: string): string {
    return `${this.config.get('PUBLIC_URL')}/login${error ? `?error=${error}` : ''}`;
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: "Sign in through Keycloak's own page (optional)",
    description: 'Redirects (303) to Keycloak; after sign-in the browser comes back to returnTo.',
  })
  @ApiQuery({
    name: 'returnTo',
    required: false,
    example: '/users',
    description: 'App path to open after sign-in',
  })
  @ApiResponse({ status: 303, description: 'Redirect to the Keycloak login page' })
  @Get('sso')
  async login(@Query('returnTo') returnTo: unknown, @Res() res: Response): Promise<void> {
    const tx: LoginTransaction = {
      state: oidc.randomState(),
      nonce: oidc.randomNonce(),
      codeVerifier: oidc.randomPKCECodeVerifier(),
      returnTo: safeReturnTo(returnTo),
      createdAt: Date.now(),
    };
    let url: string;
    try {
      url = await this.oidc.authorizationUrl(tx);
    } catch (error) {
      this.logger.error({ err: error }, 'Could not start login');
      res.redirect(303, this.loginPage('idp_unavailable'));
      return;
    }
    res.cookie(
      loginCookieName(this.secure),
      this.cipher.encrypt(JSON.stringify(tx), 'login'),
      loginCookieOptions(this.secure),
    );
    res.redirect(303, url);
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiExcludeEndpoint()
  @Get('callback')
  async callback(@Req() req: Request, @Res() res: Response): Promise<void> {
    const cookies = (req.cookies ?? {}) as Record<string, string | undefined>;
    const raw = cookies[loginCookieName(this.secure)];
    res.clearCookie(loginCookieName(this.secure), {
      ...loginCookieOptions(this.secure),
      maxAge: undefined,
    });

    if (typeof req.query.error === 'string') {
      res.redirect(303, this.loginPage('denied'));
      return;
    }

    let tx: LoginTransaction;
    try {
      tx = JSON.parse(this.cipher.decrypt(raw ?? '', 'login')) as LoginTransaction;
      if (Date.now() - tx.createdAt > LOGIN_TTL_MS) throw new Error('login transaction expired');
    } catch {
      res.redirect(303, this.loginPage('login_expired'));
      return;
    }

    const callbackUrl = new URL(req.originalUrl, this.config.get('PUBLIC_URL'));
    let tokens;
    try {
      tokens = await this.oidc.exchangeCode(callbackUrl, tx);
    } catch (error) {
      this.logger.warn({ err: error }, 'Login callback rejected');
      res.redirect(303, this.loginPage('login_failed'));
      return;
    }

    const user = await this.findLoginUser(tokens.sub);
    if (!user || !user.isActive) {
      await this.oidc.revoke(tokens.refreshToken).catch(() => undefined);
      res.redirect(303, this.loginPage(user ? 'blocked' : 'no_access'));
      return;
    }

    await this.openSession(user, tokens, req, res);
    res.redirect(303, `${this.config.get('PUBLIC_URL')}${tx.returnTo}`);
  }

  @ApiOperation({ summary: 'Current user and a fresh CSRF token' })
  @SessionAuth()
  @ApiOkEnvelope(SessionInfoDto)
  @ApiErrors('/api/v1/auth/session', ...SESSION_ERRORS)
  @Get('session')
  session(
    @CurrentUser() user: Express.AuthenticatedUser,
    @CurrentSession() session: SessionContext,
  ): SessionInfo {
    return {
      user: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        roles: user.roles,
        lastLoginAt: session.previousLoginAt?.toISOString() ?? null,
      },
      csrfToken: session.csrfToken,
      expiresAt: session.expiresAt.toISOString(),
    };
  }

  @ApiOperation({ summary: 'Sign out and end this session' })
  @WriteAuth()
  @ApiOkEnvelope(LogoutResultDto, { message: 'messages.loggedOut' })
  @ApiErrors('/api/v1/auth/logout', ...WRITE_ERRORS)
  @Post('logout')
  @HttpCode(200)
  @ResponseMessage('messages.loggedOut')
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @CurrentUser() user: Express.AuthenticatedUser,
    @CurrentSession() session: SessionContext,
  ): Promise<{ redirectTo: string | null }> {
    const { refreshToken, idToken } = await this.sessions.destroy(session.idHash);
    res.clearCookie(sessionCookieName(this.secure), {
      httpOnly: true,
      secure: this.secure,
      sameSite: 'strict',
      path: '/',
    });
    if (refreshToken) await this.oidc.revoke(refreshToken).catch(() => undefined);
    await this.audit.recordSafe({
      actorId: user.id,
      action: 'auth.logout',
      entity: 'session',
      ip: req.ip,
    });
    const redirectTo = this.config.get('BROWSER_LOGOUT')
      ? await this.oidc.endSessionUrl(idToken ?? undefined).catch(() => null)
      : null;
    return { redirectTo };
  }

  @ApiOperation({ summary: "The user's active sessions, current one first" })
  @SessionAuth()
  @ApiOkEnvelope(ActiveSessionDto, { isArray: true })
  @ApiErrors('/api/v1/auth/sessions', ...SESSION_ERRORS)
  @Get('sessions')
  listSessions(
    @CurrentUser() user: Express.AuthenticatedUser,
    @CurrentSession() session: SessionContext,
  ) {
    return this.sessions.listForUser(user.id, session.idHash);
  }

  @ApiOperation({ summary: 'Sign out everywhere else (all sessions but this one)' })
  @WriteAuth()
  @ApiOkEnvelope(RevokedSessionsDto, { message: 'messages.sessionsRevoked' })
  @ApiErrors('/api/v1/auth/sessions', ...WRITE_ERRORS)
  @Delete('sessions')
  @ResponseMessage('messages.sessionsRevoked')
  async revokeOthers(
    @Req() req: Request,
    @CurrentUser() user: Express.AuthenticatedUser,
    @CurrentSession() session: SessionContext,
  ): Promise<{ revoked: number }> {
    const revoked = await this.sessions.deleteOthers(user.id, session.idHash);
    await this.audit.recordSafe({
      actorId: user.id,
      action: 'auth.sessions_revoked',
      entity: 'session',
      payload: { revoked },
      ip: req.ip,
    });
    return { revoked };
  }

  @Public()
  @ApiExcludeEndpoint()
  @Post('backchannel-logout')
  @HttpCode(200)
  async backchannelLogout(@Body() body: { logout_token?: unknown }): Promise<void> {
    if (typeof body?.logout_token !== 'string') throw new AppException(ErrorCode.VALIDATION_ERROR);
    try {
      const claims = await this.oidc.verifyLogoutToken(body.logout_token);
      await this.sessions.deleteByIdentity(claims);
    } catch (error) {
      if (error instanceof AppException) throw error;
      this.logger.warn({ err: error }, 'Invalid logout token');
      throw new AppException(ErrorCode.VALIDATION_ERROR);
    }
  }
}
