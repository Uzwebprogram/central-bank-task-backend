import { IdentityError } from '../src/modules/identity/keycloak-admin.client';
import { closeTestApp, createTestApp, login, type Agent, type TestContext } from './helpers';

describe('users (e2e)', () => {
  let ctx: TestContext;
  let admin: Agent;
  let adminId: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    admin = await login(ctx, 'admin@bank.uz');
    adminId = (await admin.get('/auth/session')).body.data.user.id;
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  const roleId = async (code: string) =>
    ((await admin.get('/roles')).body.data as { id: number; code: string }[]).find(
      (r) => r.code === code,
    )!.id;

  const valid = (email: string, roleIds: number[]) => ({
    firstName: "O'tkir",
    lastName: 'Abdullayev',
    email,
    password: 'Kz7!mPq2xR4t',
    roleIds,
  });

  it('lists users with search, filters and pagination meta', async () => {
    const res = await admin.get('/users?search=karimov&limit=5').expect(200);
    expect(res.body.data.map((u: { email: string }) => u.email)).toEqual(['aziz.karimov@bank.uz']);
    expect(res.body.meta).toMatchObject({ page: 1, limit: 5, total: 1, totalPages: 1 });

    const blocked = await admin.get('/users?status=blocked').expect(200);
    expect(blocked.body.data.every((u: { isActive: boolean }) => !u.isActive)).toBe(true);

    const reports = await admin.get('/users?role=REPORTS&sortBy=name&order=asc').expect(200);
    const names = reports.body.data.map((u: { firstName: string }) => u.firstName);
    expect(names).toEqual([...names].sort());
  });

  it('treats search wildcards literally', async () => {
    const res = await admin.get('/users?search=%25').expect(200);
    expect(res.body.data).toHaveLength(0);
  });

  it('rejects unknown query values', async () => {
    const res = await admin.get('/users?sortBy=password_hash').expect(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('returns stats', async () => {
    const res = await admin.get('/users/stats').expect(200);
    expect(res.body.data.total).toBe(res.body.data.active + res.body.data.blocked);
    expect(res.body.data.byRole.ADMIN).toBe(1);
  });

  it('validates input and reports every bad field in the request language', async () => {
    const res = await admin
      .send('post', '/users', {
        firstName: 'A1',
        lastName: '',
        email: 'bad',
        password: 'weak',
        roleIds: [],
      })
      .set('Accept-Language', 'en')
      .expect(400);
    const fields = Object.fromEntries(
      res.body.details.map((d: { field: string; message: string }) => [d.field, d.message]),
    );
    expect(Object.keys(fields).sort()).toEqual([
      'email',
      'firstName',
      'lastName',
      'password',
      'roleIds',
    ]);
    expect(fields.email).toBe('Invalid email format. Example: example@gmail.com');
  });

  it('rejects fields that are not in the contract', async () => {
    const res = await admin
      .send('post', '/users', { ...valid('x@bank.uz', [await roleId('PAYMENT')]), isSystem: true })
      .expect(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('never assigns ADMIN', async () => {
    const res = await admin
      .send('post', '/users', valid('new.admin@bank.uz', [await roleId('ADMIN')]))
      .expect(403);
    expect(res.body.code).toBe('ADMIN_ROLE_NOT_ASSIGNABLE');
    expect(await ctx.identity.findByEmail('new.admin@bank.uz')).toBeNull();
  });

  it('creates a user in Keycloak and the database, and audits it', async () => {
    const res = await admin
      .send('post', '/users', valid('Otkir.A@Bank.uz', [await roleId('PAYMENT')]))
      .expect(201);
    expect(res.body.message).toBe("Foydalanuvchi qo'shildi");
    expect(res.body.data).toMatchObject({
      email: 'otkir.a@bank.uz',
      isActive: true,
      roles: [{ code: 'PAYMENT' }],
    });
    expect(await ctx.identity.findByEmail('otkir.a@bank.uz')).not.toBeNull();
    const audit = await admin.get('/audit-logs?limit=1').expect(200);
    expect(audit.body.data[0]).toMatchObject({
      action: 'user.create',
      target: "O'tkir Abdullayev",
    });
  });

  it('rejects a duplicate email with a field error', async () => {
    const res = await admin
      .send('post', '/users', valid('otkir.a@bank.uz', [await roleId('PAYMENT')]))
      .expect(409);
    expect(res.body.code).toBe('EMAIL_TAKEN');
    expect(res.body.details[0].field).toBe('email');
  });

  it('maps Keycloak outages to a clear error and leaves no half-created user', async () => {
    ctx.identity.failNext = new IdentityError('IDENTITY_PROVIDER_ERROR', 'down');
    const res = await admin
      .send('post', '/users', valid('down@bank.uz', [await roleId('REPORTS')]))
      .expect(502);
    expect(res.body.code).toBe('IDENTITY_PROVIDER_ERROR');
    expect((await admin.get('/users?search=down@bank.uz')).body.data).toHaveLength(0);
  });

  it('updates profile and roles', async () => {
    const [user] = (await admin.get('/users?search=otkir.a@bank.uz')).body.data;
    const res = await admin
      .send('patch', `/users/${user.id}`, {
        lastName: 'Rasulov',
        roleIds: [await roleId('REPORTS')],
      })
      .expect(200);
    expect(res.body.data).toMatchObject({ lastName: 'Rasulov', roles: [{ code: 'REPORTS' }] });
  });

  it('does not let admins change their own roles, block or delete themselves', async () => {
    expect(
      (
        await admin
          .send('patch', `/users/${adminId}`, { roleIds: [await roleId('PAYMENT')] })
          .expect(403)
      ).body.code,
    ).toBe('CANNOT_MODIFY_SELF');
    await admin.send('patch', `/users/${adminId}/status`, { isActive: false }).expect(403);
    await admin.send('delete', `/users/${adminId}`).expect(403);
  });

  it('blocking ends the user’s sessions right away', async () => {
    const aziz = await login(ctx, 'aziz.karimov@bank.uz');
    const [user] = (await admin.get('/users?search=aziz.karimov')).body.data;
    await admin.send('patch', `/users/${user.id}/status`, { isActive: false }).expect(200);
    await aziz.get('/payments').expect(401);
    await admin.send('patch', `/users/${user.id}/status`, { isActive: true }).expect(200);
  });

  it('soft-deletes a user and frees the email', async () => {
    const [user] = (await admin.get('/users?search=otkir.a@bank.uz')).body.data;
    await admin.send('delete', `/users/${user.id}`).expect(200);
    await admin.get(`/users/${user.id}`).expect(404);
    const [row] = await ctx.sql`SELECT deleted_at FROM users WHERE id = ${user.id}`;
    expect(row?.deletedAt).toBeInstanceOf(Date);
    await admin
      .send('post', '/users', valid('otkir.a@bank.uz', [await roleId('PAYMENT')]))
      .expect(201);
  });

  it('returns 404 for malformed and unknown ids', async () => {
    expect((await admin.get('/users/not-a-uuid').expect(404)).body.code).toBe('USER_NOT_FOUND');
    await admin.get('/users/00000000-0000-4000-8000-000000000000').expect(404);
  });
});
