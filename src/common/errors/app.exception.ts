import { HttpException, HttpStatus } from '@nestjs/common';
import { ERROR_MESSAGES, ErrorCode, type ApiFieldError } from '../../shared';

const STATUS_BY_CODE: Record<ErrorCode, HttpStatus> = {
  VALIDATION_ERROR: HttpStatus.BAD_REQUEST,
  UNAUTHORIZED: HttpStatus.UNAUTHORIZED,
  SESSION_EXPIRED: HttpStatus.UNAUTHORIZED,
  CSRF_INVALID: HttpStatus.FORBIDDEN,
  FORBIDDEN: HttpStatus.FORBIDDEN,
  USER_BLOCKED: HttpStatus.FORBIDDEN,
  ADMIN_ROLE_NOT_ASSIGNABLE: HttpStatus.FORBIDDEN,
  CANNOT_MODIFY_SELF: HttpStatus.FORBIDDEN,
  USER_NOT_FOUND: HttpStatus.NOT_FOUND,
  ROLE_NOT_FOUND: HttpStatus.NOT_FOUND,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  EMAIL_TAKEN: HttpStatus.CONFLICT,
  CONFLICT: HttpStatus.CONFLICT,
  TOO_MANY_REQUESTS: HttpStatus.TOO_MANY_REQUESTS,
  IDENTITY_PROVIDER_ERROR: HttpStatus.BAD_GATEWAY,
  INTERNAL_ERROR: HttpStatus.INTERNAL_SERVER_ERROR,
};

export class AppException extends HttpException {
  constructor(
    readonly code: ErrorCode,
    message: string = ERROR_MESSAGES[code],
    readonly details?: ApiFieldError[],
  ) {
    super(message, STATUS_BY_CODE[code]);
  }
}
