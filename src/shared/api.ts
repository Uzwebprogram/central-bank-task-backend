import type { ErrorCode } from './errors';
import type { RoleCode } from './roles';

export interface ApiSuccess<T> {
  success: true;
  message?: string;
  data: T;
  meta?: PaginationMeta;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiFieldError {
  field: string;
  message: string;
}

export interface ApiFailure {
  success: false;
  statusCode: number;
  code: ErrorCode;
  message: string;
  details?: ApiFieldError[];
  path: string;
  timestamp: string;
  requestId?: string;
}

export interface SessionUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  roles: RoleCode[];
  lastLoginAt: string | null;
}

export interface SessionInfo {
  user: SessionUser;
  csrfToken: string;
  expiresAt: string;
}

export const CSRF_HEADER = 'x-csrf-token';
