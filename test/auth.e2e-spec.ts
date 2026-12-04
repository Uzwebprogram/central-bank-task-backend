import request from 'supertest';
import { closeTestApp, createTestApp, kcId, login, ORIGIN, type TestContext } from './helpers';

describe('auth (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  const server = () => ctx.app.getHttpServer() as Parameters<typeof request>[0];

  it('rejects requests without a session cookie', async () => {
    const res = await request(server()).get('/api/v1/users').expect(401);
    expect(res.body).toMatchObject({ success: false, code: 'UNAUTHORIZED' });
  });

  it('answers in the requested language', async () => {
    const ru = await request(server())
      .get('/api/v1/users')
      .set('Accept-Language', 'ru-RU,ru;q=0.9');
    expect(ru.body.message).toBe('Необходимо войти в систему');
    const en = await request(server()).get('/api/v1/users').set('Accept-Language', 'en');
    expect(en.body.message).toBe('You need to sign in');
  });

  it('starts login with a sealed transaction cookie and a safe returnTo', async () => {
    const res = await request(server()).get('/api/v1/auth/login?returnTo=//evil.com').expect(303);
    expect(res.headers.location).toMatch(/^http:\/\/idp\.test\/authorize\?state=/);
    const cookie = (res.headers['set-cookie'] as unknown as string[])[0]!;
    expect(cookie).toMatch(/^urm_login=v1\./);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
  });

  it('refuses a callback with a forged state', async () => {
    const start = await request(server()).get('/api/v1/auth/login').expect(303);
    const loginCookie = (start.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
    const res = await request(server())
      .get(`/api/v1/auth/callback?code=${kcId('admin@bank.uz')}&state=forged`)
      .set('Cookie', loginCookie)
      .expect(303);
    expect(res.headers.location).toBe(`${ORIGIN}/login?error=login_failed`);
    expect(res.headers['set-cookie']?.toString()).not.toMatch(/urm_sid=[^;]/);
  });

  it('refuses a callback without the transaction cookie', async () => {
    const res = await request(server()).get('/api/v1/auth/callback?code=x&state=y').expect(303);
    expect(res.headers.location).toBe(`${ORIGIN}/login?error=login_expired`);
  });

  it('keeps blocked users out', async () => {
    const start = await request(server()).get('/api/v1/auth/login').expect(303);
    const state = new URL(start.headers.location as string).searchParams.get('state');
    const loginCookie = (start.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
    const res = await request(server())
      .get(`/api/v1/auth/callback?code=${kcId('jasur.m@bank.uz')}&state=${state}`)
      .set('Cookie', loginCookie)
      .expect(303);
    expect(res.headers.location).toBe(`${ORIGIN}/login?error=blocked`);
  });

  it('signs in and returns the session with roles from the database', async () => {
    const agent = await login(ctx, 'sardor.t@bank.uz');
    const res = await agent.get('/auth/session').expect(200);
    expect(res.body.data.user).toMatchObject({
      email: 'sardor.t@bank.uz',
      roles: ['PAYMENT', 'REPORTS'],
    });
    expect(res.body.data.csrfToken).toHaveLength(43);
    expect(JSON.stringify(res.body)).not.toMatch(/rt-|at-|id-\d/);
  });

  it('stores tokens encrypted and only a hash of the session id', async () => {
    const agent = await login(ctx, 'aziz.karimov@bank.uz');
    const sid = agent.cookie.split('=')[1]!;
    const rows = await ctx.sql<{ idHash: Buffer; refreshTokenEnc: string }[]>`
      SELECT id_hash, refresh_token_enc FROM sessions`;
    expect(rows.some((r) => r.idHash.toString('base64url') === sid)).toBe(false);
    expect(
      rows.every((r) => r.refreshTokenEnc.startsWith('v1.') && !r.refreshTokenEnc.includes('rt-')),
    ).toBe(true);
  });

  it('enforces roles on the server', async () => {
    const agent = await login(ctx, 'aziz.karimov@bank.uz');
    await agent.get('/payments').expect(200);
    const res = await agent.get('/reports').expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
    await agent.get('/users').expect(403);
  });

  it('lets ADMIN into every section', async () => {
    const agent = await login(ctx, 'admin@bank.uz');
    await agent.get('/payments').expect(200);
    await agent.get('/reports/summary').expect(200);
    await agent.get('/audit-logs').expect(200);
  });

  describe('csrf', () => {
    it('rejects writes without the token', async () => {
      const agent = await login(ctx, 'admin@bank.uz');
      const res = await request(server())
        .delete('/api/v1/auth/sessions')
        .set('Cookie', agent.cookie)
        .set('Origin', ORIGIN)
        .expect(403);
      expect(res.body.code).toBe('CSRF_INVALID');
    });

    it('rejects writes from another origin even with the token', async () => {
      const agent = await login(ctx, 'admin@bank.uz');
      await request(server())
        .delete('/api/v1/auth/sessions')
        .set('Cookie', agent.cookie)
        .set('Origin', 'https://evil.example')
        .set('X-CSRF-Token', agent.csrf)
        .expect(403);
    });

    it('rejects cross-site fetches that hide the origin', async () => {
      const agent = await login(ctx, 'admin@bank.uz');
      await request(server())
        .delete('/api/v1/auth/sessions')
        .set('Cookie', agent.cookie)
        .set('Sec-Fetch-Site', 'cross-site')
        .set('X-CSRF-Token', agent.csrf)
        .expect(403);
    });

    it('accepts writes with the right token and origin', async () => {
      const agent = await login(ctx, 'admin@bank.uz');
      await agent.send('delete', '/auth/sessions').expect(200);
    });
  });

  describe('refresh', () => {
    it('refreshes an expired access token once, even under parallel requests', async () => {
      const agent = await login(ctx, 'dilnoza.yusupova@bank.uz');
      await ctx.sql`UPDATE sessions SET access_expires_at = now() - interval '1 minute'`;
      const before = ctx.oidc.refreshCalls;
      const results = await Promise.all(Array.from({ length: 5 }, () => agent.get('/reports')));
      expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
      expect(ctx.oidc.refreshCalls - before).toBe(1);
    });

    it('ends the session when Keycloak no longer accepts the refresh token', async () => {
      const agent = await login(ctx, 'dilnoza.yusupova@bank.uz');
      ctx.oidc.liveRefresh.clear();
      await ctx.sql`UPDATE sessions SET access_expires_at = now() - interval '1 minute'`;
      const res = await agent.get('/reports').expect(401);
      expect(res.body.code).toBe('SESSION_EXPIRED');
      await agent.get('/auth/session').expect(401);
    });
  });

  it('expires idle sessions', async () => {
    const agent = await login(ctx, 'aziz.karimov@bank.uz');
    await ctx.sql`UPDATE sessions SET last_seen_at = now() - interval '2 hours'`;
    await agent.get('/auth/session').expect(401);
  });

  it('logs out, revokes the refresh token and clears the cookie', async () => {
    const agent = await login(ctx, 'aziz.karimov@bank.uz');
    const res = await agent.send('post', '/auth/logout').expect(200);
    expect(res.body.data.redirectTo).toBe('http://idp.test/logout');
    expect(res.headers['set-cookie']?.toString()).toMatch(/urm_sid=;/);
    expect(ctx.oidc.revoked.length).toBeGreaterThan(0);
    await agent.get('/auth/session').expect(401);
  });

  it('handles back-channel logout from Keycloak', async () => {
    const agent = await login(ctx, 'sardor.t@bank.uz');
    await request(server())
      .post('/api/v1/auth/backchannel-logout')
      .type('form')
      .send({ logout_token: `valid:kc-session-${kcId('sardor.t@bank.uz')}` })
      .expect(200);
    await agent.get('/auth/session').expect(401);
    await request(server())
      .post('/api/v1/auth/backchannel-logout')
      .type('form')
      .send({ logout_token: 'forged' })
      .expect(400);
  });

  it('lists active sessions and closes the others', async () => {
    const first = await login(ctx, 'malika.e@bank.uz');
    const second = await login(ctx, 'malika.e@bank.uz');
    const list = await second.get('/auth/sessions').expect(200);
    expect(list.body.data).toHaveLength(2);
    expect(list.body.data[0].current).toBe(true);
    const res = await second.send('delete', '/auth/sessions').expect(200);
    expect(res.body.data.revoked).toBe(1);
    await first.get('/auth/session').expect(401);
    await second.get('/auth/session').expect(200);
  });
});
