import request from 'supertest';
import { closeTestApp, createTestApp, login, type Agent, type TestContext } from './helpers';

interface LogItem {
  method: string;
  path: string;
  statusCode: number;
  user: { email: string } | null;
  ip: string | null;
  userAgent: string | null;
  query: Record<string, unknown>;
  body: Record<string, unknown> | null;
}

describe('api logs (e2e)', () => {
  let ctx: TestContext;
  let admin: Agent;

  beforeAll(async () => {
    ctx = await createTestApp();
    admin = await login(ctx, 'admin@bank.uz');
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  async function logs(query: string): Promise<LogItem[]> {
    for (let i = 0; i < 20; i++) {
      const res = await admin.get(`/api-logs?limit=100&${query}`).expect(200);
      if (res.body.data.length) return res.body.data as LogItem[];
      await new Promise((r) => setTimeout(r, 50));
    }
    return [];
  }

  it('records who called which endpoint, from where and with what body', async () => {
    const users = (await admin.get('/users?search=karimov').expect(200)).body.data;
    await admin
      .send('patch', `/users/${users[0].id}`, { lastName: 'Karimovv', password: 'Kz7!mPq2xR4t' })
      .set('User-Agent', 'jest-agent')
      .expect(200);

    const [entry] = await logs('method=PATCH');
    expect(entry).toMatchObject({
      method: 'PATCH',
      path: `/api/v1/users/${users[0].id}`,
      statusCode: 200,
      user: { email: 'admin@bank.uz' },
      userAgent: 'jest-agent',
      body: { lastName: 'Karimovv', password: '[hidden]' },
    });
    expect(entry!.ip).toBeTruthy();

    const reads = await logs('method=GET&search=/api/v1/users');
    const list = reads.find((l) => l.path === '/api/v1/users');
    expect(list).toMatchObject({ query: { search: 'karimov' }, body: null });
  });

  it('records failed and anonymous requests, without the password', async () => {
    await request(ctx.app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@bank.uz', password: 'wrong-password' })
      .expect(401);
    const [entry] = await logs('search=auth/login&status=4xx');
    expect(entry).toMatchObject({
      statusCode: 401,
      user: null,
      body: { email: 'admin@bank.uz', password: '[hidden]' },
    });
  });

  it('filters writes only and does not log reading the log itself', async () => {
    const writes = await logs('writesOnly=true');
    expect(writes.every((l) => l.method !== 'GET')).toBe(true);
    const all = await logs('search=api-logs');
    expect(all).toHaveLength(0);
  });

  it('is only for admins', async () => {
    const payment = await login(ctx, 'aziz.karimov@bank.uz');
    await payment.get('/api-logs').expect(403);
    await admin.get('/api-logs?status=3xx').expect(400);
  });

  it('counts requests per hour and the busiest endpoints', async () => {
    await admin.get('/roles').expect(200);
    await admin.get('/roles').expect(200);
    let stats = (await admin.get('/api-logs/stats').expect(200)).body.data;
    for (let i = 0; i < 20 && !stats.topPaths.length; i++) {
      await new Promise((r) => setTimeout(r, 50));
      stats = (await admin.get('/api-logs/stats').expect(200)).body.data;
    }
    expect(stats.hourly).toHaveLength(24);
    const total = stats.hourly.reduce((s: number, h: { total: number }) => s + h.total, 0);
    expect(total).toBeGreaterThan(0);
    expect(
      stats.topPaths.every((p: { path: string }) => !/[0-9a-f]{8}-[0-9a-f]{4}/.test(p.path)),
    ).toBe(true);

    const payments = await login(ctx, 'aziz.karimov@bank.uz');
    await payments.get('/api-logs/stats').expect(403);
  });
});
