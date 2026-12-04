export const RoleCode = {
  ADMIN: 'ADMIN',
  PAYMENT: 'PAYMENT',
  REPORTS: 'REPORTS',
} as const;

export type RoleCode = (typeof RoleCode)[keyof typeof RoleCode];

export const ROLE_CODES: readonly RoleCode[] = Object.values(RoleCode);

export const ASSIGNABLE_ROLES: readonly RoleCode[] = [RoleCode.PAYMENT, RoleCode.REPORTS];

export function isRoleCode(value: unknown): value is RoleCode {
  return typeof value === 'string' && (ROLE_CODES as readonly string[]).includes(value);
}

export function hasAnyRole(userRoles: readonly RoleCode[], required: readonly RoleCode[]): boolean {
  if (required.length === 0) return true;
  if (userRoles.includes(RoleCode.ADMIN)) return true;
  return required.some((role) => userRoles.includes(role));
}
