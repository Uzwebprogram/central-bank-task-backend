import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { resolveLanguage, translate } from '../../i18n/i18n';
import type { ApiSuccess } from '../../shared';
import { map, type Observable } from 'rxjs';
import { RESPONSE_MESSAGE_KEY } from '../decorators/response-message.decorator';
import { Paginated } from '../dto/pagination.dto';

@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<T, ApiSuccess<unknown>> {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler<T>): Observable<ApiSuccess<unknown>> {
    const key = this.reflector.getAllAndOverride<string | undefined>(RESPONSE_MESSAGE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const request = context.switchToHttp().getRequest<Request>();
    const message = key
      ? translate(resolveLanguage(request.headers['accept-language']), key)
      : undefined;
    return next.handle().pipe(
      map((result) => {
        if (result instanceof Paginated) {
          return { success: true as const, message, data: result.items, meta: result.meta };
        }
        return { success: true as const, message, data: result ?? null };
      }),
    );
  }
}
