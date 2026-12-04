import request from 'supertest';
import { closeTestApp, createTestApp, ORIGIN, type TestContext } from './helpers';

describe('password login (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  const server = () => ctx.app.getHttpServer() as Parameters<typeof request>[0];
  const post = (body: object, origin: string | null = ORIGIN) => {
    const req = request(server()).post('/api/v1/auth/login');
    return (origin ? req.set('Origin', origin) : req).send(body);
  };

  it('signs in with email and password and sets only an httpOnly cookie', async () => {
    const res = await post({ email: ' Admin@Bank.uz ', password: 'Demo@2026' }).expect(200);
    expect(res.body.data.user).toMatchObject({ email: 'admin@bank.uz', roles: ['ADMIN'] });
    expect(res.body.data.csrfToken).toHaveLength(43);
    const cookie = (res.headers['set-cookie'] as unknown as string[]).find((c) =>
      c.startsWith('urm_sid='),
    )!;
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(JSON.stringify(res.body)).not.toMatch(/rt-|at-\d/);

    const session = await request(server())
      .get('/api/v1/auth/session')
      .set('Cookie', cookie.split(';')[0]!)
      .expect(200);
    expect(session.body.data.csrfToken).toBe(res.body.data.csrfToken);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const wrong = await post({ email: 'admin@bank.uz', password: 'Wrong@2026' }).expect(401);
    const unknown = await post({ email: 'nobody@bank.uz', password: 'Demo@2026' }).expect(401);
    expect(wrong.body.code).toBe('INVALID_CREDENTIALS');
    expect(unknown.body.code).toBe('INVALID_CREDENTIALS');
    expect(wrong.body.message).toBe(unknown.body.message);
  });

  it('answers in the requested language', async () => {
    const res = await post({ email: 'admin@bank.uz', password: 'nope' })
      .set('Accept-Language', 'ru')
      .expect(401);
    expect(res.body.message).toBe('Неверный email или пароль');
  });

  it('refuses blocked accounts', async () => {
    const res = await post({ email: 'jasur.m@bank.uz', password: 'Demo@2026' }).expect(403);
    expect(res.body.code).toBe('USER_BLOCKED');
  });

  it('validates the form', async () => {
    const res = await post({ email: 'not-an-email', password: '' }).expect(400);
    expect(res.body.details.map((d: { field: string }) => d.field).sort()).toEqual([
      'email',
      'password',
    ]);
  });

  it('blocks login from another site (login CSRF)', async () => {
    const res = await post(
      { email: 'admin@bank.uz', password: 'Demo@2026' },
      'https://evil.example',
    ).expect(403);
    expect(res.body.code).toBe('CSRF_INVALID');
  });

  it('replaces an existing session instead of keeping both', async () => {
    const first = await post({ email: 'aziz.karimov@bank.uz', password: 'Demo@2026' }).expect(200);
    const cookie = (first.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
    await post({ email: 'aziz.karimov@bank.uz', password: 'Demo@2026' })
      .set('Cookie', cookie)
      .expect(200);
    await request(server()).get('/api/v1/auth/session').set('Cookie', cookie).expect(401);
  });

  it('rate-limits repeated attempts', async () => {
    const results: number[] = [];
    for (let i = 0; i < 12; i++) {
      results.push(
        (await post({ email: 'dilnoza.yusupova@bank.uz', password: `Wrong@${i}` })).status,
      );
    }
    expect(results).toContain(429);
  });
});
