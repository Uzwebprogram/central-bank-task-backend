import { applyDecorators, type Type } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, ApiSecurity, getSchemaPath } from '@nestjs/swagger';
import type {
  ReferenceObject,
  SchemaObject,
} from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';
import { translate } from '../../i18n/i18n';
import { ErrorCode } from '../../shared';
import { STATUS_BY_CODE } from '../errors/app.exception';
import { ErrorResponseDto, FieldErrorDto, PaginationMetaDto } from './envelope.dto';

interface OkOptions {
  status?: number;
  description?: string;
  isArray?: boolean;
  paginated?: boolean;
  message?: string;
}

export function ApiOkEnvelope(model: Type<unknown> | null, options: OkOptions = {}) {
  const ref: SchemaObject | ReferenceObject = model
    ? { $ref: getSchemaPath(model) }
    : { type: 'object', nullable: true, example: null };
  const data: SchemaObject | ReferenceObject =
    options.isArray || options.paginated ? { type: 'array', items: ref } : ref;

  const properties: Record<string, SchemaObject | ReferenceObject> = {
    success: { type: 'boolean', example: true },
    data,
  };
  if (options.message) {
    properties.message = { type: 'string', example: translate('uz', options.message) };
  }
  if (options.paginated) properties.meta = { $ref: getSchemaPath(PaginationMetaDto) };

  return applyDecorators(
    ApiExtraModels(PaginationMetaDto, ...(model ? [model] : [])),
    ApiResponse({
      status: options.status ?? 200,
      description: options.description ?? 'Success',
      schema: {
        type: 'object',
        required: ['success', 'data', ...(options.paginated ? ['meta'] : [])],
        properties,
      },
    }),
  );
}

const VALIDATION_DETAILS: FieldErrorDto[] = [
  { field: 'email', message: translate('uz', 'validation.email.pattern') },
];

function example(code: ErrorCode, path: string) {
  return {
    success: false,
    statusCode: STATUS_BY_CODE[code],
    code,
    message: translate('uz', `errors.${code}`),
    ...(code === ErrorCode.VALIDATION_ERROR ? { details: VALIDATION_DETAILS } : {}),
    path,
    timestamp: '2026-12-07T10:15:30.000Z',
    requestId: 'b6f1c2d4-3e5a-4f7b-9c8d-1a2b3c4d5e6f',
  };
}

const STATUS_TEXT: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  502: 'Bad Gateway',
};

export function ApiErrors(path: string, ...codes: ErrorCode[]) {
  const byStatus = new Map<number, ErrorCode[]>();
  for (const code of codes) {
    const status = STATUS_BY_CODE[code];
    byStatus.set(status, [...(byStatus.get(status) ?? []), code]);
  }
  return applyDecorators(
    ApiExtraModels(ErrorResponseDto, FieldErrorDto),
    ...[...byStatus].map(([status, list]) =>
      ApiResponse({
        status,
        description: `${STATUS_TEXT[status] ?? 'Error'}: ${list.join(', ')}`,
        content: {
          'application/json': {
            schema: { $ref: getSchemaPath(ErrorResponseDto) },
            examples: Object.fromEntries(
              list.map((code) => [code, { summary: code, value: example(code, path) }]),
            ),
          },
        },
      }),
    ),
  );
}

export const SESSION_ERRORS = [ErrorCode.UNAUTHORIZED, ErrorCode.SESSION_EXPIRED] as const;
export const WRITE_ERRORS = [...SESSION_ERRORS, ErrorCode.CSRF_INVALID] as const;

export const SessionAuth = () => ApiSecurity('session');
export const WriteAuth = () => ApiSecurity({ session: [], csrf: [] });
