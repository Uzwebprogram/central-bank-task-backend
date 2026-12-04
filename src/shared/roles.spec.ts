import { hasAnyRole, isRoleCode, RoleCode } from './roles';

describe('hasAnyRole', () => {
  it('lets ADMIN through any requirement', () => {
    expect(hasAnyRole([RoleCode.ADMIN], [RoleCode.PAYMENT])).toBe(true);
  });

  it('matches at least one required role', () => {
    expect(hasAnyRole([RoleCode.PAYMENT], [RoleCode.PAYMENT, RoleCode.REPORTS])).toBe(true);
    expect(hasAnyRole([RoleCode.REPORTS], [RoleCode.PAYMENT])).toBe(false);
  });

  it('allows when nothing is required', () => {
    expect(hasAnyRole([], [])).toBe(true);
  });
});

describe('isRoleCode', () => {
  it('narrows only known codes', () => {
    expect(isRoleCode('PAYMENT')).toBe(true);
    expect(isRoleCode('payment')).toBe(false);
    expect(isRoleCode(1)).toBe(false);
  });
});
