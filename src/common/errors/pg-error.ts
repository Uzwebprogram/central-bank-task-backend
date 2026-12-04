import { HttpStatus } from '@nestjs/common';
import { ERROR_MESSAGES, ErrorCode } from '../../shared';

interface PgLikeError {
  name: string;
  code: string;
  constraint_name?: string;
}

export function isPgError(error: unknown): error is PgLikeError {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { name?: unknown }).name === 'PostgresError' &&
    typeof (error as { code?: unknown }).code === 'string'
  );
}

export function mapPgError(
  error: PgLikeError,
): { status: HttpStatus; code: ErrorCode; message: string } | null {
  switch (error.code) {
    case '23505':
      if (error.constraint_name?.includes('email')) {
        return {
          status: HttpStatus.CONFLICT,
          code: ErrorCode.EMAIL_TAKEN,
          message: ERROR_MESSAGES.EMAIL_TAKEN,
        };
      }
      return {
        status: HttpStatus.CONFLICT,
        code: ErrorCode.CONFLICT,
        message: ERROR_MESSAGES.CONFLICT,
      };
    case '23503':
      return {
        status: HttpStatus.CONFLICT,
        code: ErrorCode.CONFLICT,
        message: ERROR_MESSAGES.CONFLICT,
      };
    case '22P02':
    case '23514':
      return {
        status: HttpStatus.BAD_REQUEST,
        code: ErrorCode.VALIDATION_ERROR,
        message: ERROR_MESSAGES.VALIDATION_ERROR,
      };
    default:
      return null;
  }
}
