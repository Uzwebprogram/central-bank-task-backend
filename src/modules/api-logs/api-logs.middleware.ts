import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { ApiLogsService } from './api-logs.service';
import { maskSecrets } from './mask';

export function shouldSkip(method: string, path: string): boolean {
  if (method === 'OPTIONS' || method === 'HEAD') return true;
  if (path.startsWith('/api/v1/health')) return true;
  return method === 'GET' && path.startsWith('/api/v1/api-logs');
}

@Injectable()
export class ApiLogsMiddleware implements NestMiddleware {
  private readonly logger = new Logger(ApiLogsMiddleware.name);

  constructor(private readonly apiLogs: ApiLogsService) {}

  use(req: Request, res: Response, next: NextFunction): void {
    const started = process.hrtime.bigint();
    const path = req.originalUrl.split('?')[0] ?? req.originalUrl;

    res.on('finish', () => {
      if (shouldSkip(req.method, path)) return;
      const hasBody =
        req.method !== 'GET' &&
        typeof req.body === 'object' &&
        req.body !== null &&
        Object.keys(req.body as object).length > 0;
      this.apiLogs
        .record({
          userId: req.user?.id ?? null,
          method: req.method,
          path,
          statusCode: res.statusCode,
          durationMs: Number((process.hrtime.bigint() - started) / 1_000_000n),
          ip: req.ip ?? null,
          userAgent: req.headers['user-agent']?.slice(0, 300) ?? null,
          requestId: typeof req.id === 'string' ? req.id : null,
          query: maskSecrets(req.query ?? {}),
          body: hasBody ? maskSecrets(req.body) : null,
        })
        .catch((error: unknown) =>
          this.logger.error({ err: error, path }, 'Could not write api log'),
        );
    });
    next();
  }
}
