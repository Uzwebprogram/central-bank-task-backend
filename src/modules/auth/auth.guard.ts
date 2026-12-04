import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { IS_PUBLIC_KEY } from '../../common/decorators/public.decorator';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import { safeEqual } from '../../common/crypto/token-cipher';
import { AppException } from '../../common/errors/app.exception';
import { AppConfig } from '../../config/app-config.service';
import { CSRF_HEADER, ErrorCode, hasAnyRole, type RoleCode } from '../../shared';
import { sessionCookieName } from './cookies';
import { SessionsService } from './sessions.service';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function assertSameOrigin(request: Request, origin: string): void {
  const sent = request.headers.origin;
  const fetchSite = request.headers['sec-fetch-site'];
  if (sent !== undefined && sent !== origin) throw new AppException(ErrorCode.CSRF_INVALID);
  if (sent === undefined && fetchSite !== undefined && fetchSite !== 'same-origin') {
    throw new AppException(ErrorCode.CSRF_INVALID);
  }
}

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly cookieName: string;
  private readonly origin: string;

  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionsService,
    config: AppConfig,
  ) {
    this.cookieName = sessionCookieName(config.get('COOKIE_SECURE'));
    this.origin = new URL(config.get('PUBLIC_URL')).origin;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const sid = (request.cookies as Record<string, string | undefined> | undefined)?.[
      this.cookieName
    ];
    if (!sid) throw new AppException(ErrorCode.UNAUTHORIZED);

    const session = await this.sessions.find(sid);
    if (!session) throw new AppException(ErrorCode.SESSION_EXPIRED);

    if (!SAFE_METHODS.has(request.method)) this.checkCsrf(request, session.csrfToken);

    await this.sessions.refreshIfNeeded(session);
    await this.sessions.touch(session);

    request.user = session.user;
    request.session = session;

    const roles = this.reflector.getAllAndOverride<RoleCode[] | undefined>(ROLES_KEY, targets);
    if (roles?.length && !hasAnyRole(session.user.roles, roles)) {
      throw new AppException(ErrorCode.FORBIDDEN);
    }
    return true;
  }

  private checkCsrf(request: Request, expected: string): void {
    const origin = request.headers.origin;
    const fetchSite = request.headers['sec-fetch-site'];
    if (origin !== undefined && origin !== this.origin)
      throw new AppException(ErrorCode.CSRF_INVALID);
    if (origin === undefined && fetchSite !== undefined && fetchSite !== 'same-origin') {
      throw new AppException(ErrorCode.CSRF_INVALID);
    }
    const token = request.headers[CSRF_HEADER];
    if (typeof token !== 'string' || !safeEqual(token, expected)) {
      throw new AppException(ErrorCode.CSRF_INVALID);
    }
  }
}
