import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { SessionContext } from '../../modules/auth/sessions.service';
import { AppException } from '../errors/app.exception';
import { ErrorCode } from '../../shared';

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext) => {
  const user = ctx.switchToHttp().getRequest<Request>().user;
  if (!user) throw new AppException(ErrorCode.UNAUTHORIZED);
  return user;
});

export const CurrentSession = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): SessionContext => {
    const session = ctx.switchToHttp().getRequest<Request>().session;
    if (!session) throw new AppException(ErrorCode.UNAUTHORIZED);
    return session;
  },
);
