import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { resolveLanguage, translate } from '../../i18n/i18n';
import { ErrorCode, type ApiFailure, type ApiFieldError } from '../../shared';
import { AppException } from '../errors/app.exception';
import { isPgError, mapPgError } from '../errors/pg-error';

const CODE_BY_STATUS: Partial<Record<number, ErrorCode>> = {
  400: ErrorCode.VALIDATION_ERROR,
  401: ErrorCode.UNAUTHORIZED,
  403: ErrorCode.FORBIDDEN,
  404: ErrorCode.NOT_FOUND,
  409: ErrorCode.CONFLICT,
  429: ErrorCode.TOO_MANY_REQUESTS,
};

interface Resolved {
  status: number;
  code: ErrorCode;
  details?: ApiFieldError[];
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();
    const lang = resolveLanguage(request.headers['accept-language']);

    const { status, code, details } = this.resolve(exception);

    if (status >= 500) {
      this.logger.error(
        { err: exception, path: request.originalUrl, requestId: request.id },
        'Unhandled exception',
      );
    }

    const body: ApiFailure = {
      success: false,
      statusCode: status,
      code,
      message: translate(lang, `errors.${code}`),
      ...(details?.length
        ? { details: details.map((d) => ({ field: d.field, message: translate(lang, d.message) })) }
        : {}),
      path: request.originalUrl,
      timestamp: new Date().toISOString(),
      requestId: typeof request.id === 'string' ? request.id : undefined,
    };
    response.status(status).json(body);
  }

  private resolve(exception: unknown): Resolved {
    if (exception instanceof AppException) {
      return { status: exception.getStatus(), code: exception.code, details: exception.details };
    }
    if (exception instanceof ThrottlerException) {
      return { status: HttpStatus.TOO_MANY_REQUESTS, code: ErrorCode.TOO_MANY_REQUESTS };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const code =
        CODE_BY_STATUS[status] ?? (status >= 500 ? ErrorCode.INTERNAL_ERROR : ErrorCode.CONFLICT);
      return { status, code };
    }
    if (isPgError(exception)) {
      const mapped = mapPgError(exception);
      if (mapped) return mapped;
    }
    return { status: HttpStatus.INTERNAL_SERVER_ERROR, code: ErrorCode.INTERNAL_ERROR };
  }
}
