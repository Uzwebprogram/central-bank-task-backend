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
import { ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import * as oidc from 'openid-client';
import { CurrentSession, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { TokenCipher } from '../../common/crypto/token-cipher';
import { AppException } from '../../common/errors/app.exception';
import { AppConfig } from '../../config/app-config.service';
import type { Sql } from '../../database/create-sql';
import { SQL } from '../../database/database.constants';
import { ErrorCode, type SessionInfo } from '../../shared';
import { AuditService } from '../audit/audit.service';
import {
  loginCookieName,
  loginCookieOptions,
  sessionCookieName,
  sessionCookieOptions,
} from './cookies';
import { OIDC_CLIENT, type OidcClient } from './oidc.client';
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

  private loginPage(error?: string): string {
    return `${this.config.get('PUBLIC_URL')}/login${error ? `?error=${error}` : ''}`;
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get('login')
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

    const [user] = await this.sql<{ id: string; isActive: boolean; lastLoginAt: Date | null }[]>`
      SELECT id, is_active, last_login_at FROM users
      WHERE keycloak_id = ${tokens.sub} AND deleted_at IS NULL`;
    if (!user || !user.isActive) {
      await this.oidc.revoke(tokens.refreshToken).catch(() => undefined);
      res.redirect(303, this.loginPage(user ? 'blocked' : 'no_access'));
      return;
    }

    await this.sql`UPDATE users SET last_login_at = now() WHERE id = ${user.id}`;
    const { sid, expiresAt } = await this.sessions.create({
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
    res.redirect(303, `${this.config.get('PUBLIC_URL')}${tx.returnTo}`);
  }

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
    const redirectTo = await this.oidc.endSessionUrl(idToken ?? undefined).catch(() => null);
    return { redirectTo };
  }

  @Get('sessions')
  listSessions(
    @CurrentUser() user: Express.AuthenticatedUser,
    @CurrentSession() session: SessionContext,
  ) {
    return this.sessions.listForUser(user.id, session.idHash);
  }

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
