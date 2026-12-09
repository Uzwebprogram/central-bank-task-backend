import { closeTestApp, createTestApp, login, type TestContext } from './helpers';

describe('payments and reports (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  it('filters payments and keeps the summary consistent', async () => {
    const agent = await login(ctx, 'aziz.karimov@bank.uz');
    const all = await agent.get('/payments/summary').expect(200);
    const { total, byStatus } = all.body.data;
    expect(total.count).toBe(
      byStatus.SUCCESS.count + byStatus.PENDING.count + byStatus.CANCELLED.count,
    );

    const cards = await agent.get('/payments?method=CARD&limit=100').expect(200);
    expect(cards.body.data.every((p: { method: string }) => p.method === 'CARD')).toBe(true);
    expect(typeof cards.body.data[0].amount).toBe('number');

    await agent.get('/payments?from=2026-13-01').expect(400);
  });

  it('returns one row per day for the payments chart', async () => {
    const agent = await login(ctx, 'aziz.karimov@bank.uz');
    const res = await agent.get('/payments/daily?days=14').expect(200);
    const days = res.body.data as {
      date: string;
      count: number;
      success: number;
      amount: number;
    }[];
    expect(days).toHaveLength(14);
    expect(days[0]!.date < days[13]!.date).toBe(true);
    expect(days.every((d) => d.success <= d.count && typeof d.amount === 'number')).toBe(true);

    await agent.get('/payments/daily?days=500').expect(400);
    const reports = await login(ctx, 'dilnoza.yusupova@bank.uz');
    await reports.get('/payments/daily').expect(403);
  });

  it('groups payments by day, week, month and year for the dashboard filter', async () => {
    const agent = await login(ctx, 'aziz.karimov@bank.uz');
    type Point = { date: string; count: number; success: number; amount: number };

    const days = (await agent.get('/payments/trend').expect(200)).body.data as Point[];
    expect(days).toHaveLength(30);

    const months = (
      await agent.get('/payments/trend?period=month&from=2026-01-15&to=2026-12-09').expect(200)
    ).body.data as Point[];
    expect(months.map((m) => m.date)).toEqual(
      Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}-01`),
    );

    const weeks = (
      await agent.get('/payments/trend?period=week&from=2026-11-02&to=2026-11-29').expect(200)
    ).body.data as Point[];
    expect(weeks).toHaveLength(4);
    expect(weeks[0]!.date).toBe('2026-11-02');

    const all = (
      await agent.get('/payments/trend?period=year&from=2020-01-01&to=2030-12-31').expect(200)
    ).body.data as Point[];
    const summary = (await agent.get('/payments/summary').expect(200)).body.data;
    expect(all.reduce((s, y) => s + y.count, 0)).toBe(summary.total.count);

    await agent.get('/payments/trend?from=2026-12-09&to=2026-12-01').expect(400);
    await agent.get('/payments/trend?period=day&from=2020-01-01&to=2026-12-01').expect(400);
    await agent.get('/payments/trend?period=hour').expect(400);
  });

  it('gives the revenue series and date-filtered list to the reports role', async () => {
    const agent = await login(ctx, 'dilnoza.yusupova@bank.uz');
    const res = await agent
      .get('/reports/revenue?period=month&from=2026-01-01&to=2026-06-30')
      .expect(200);
    expect(res.body.data).toHaveLength(6);
    const list = await agent.get('/reports?from=2026-11-01&to=2026-11-30&limit=100').expect(200);
    const rows = list.body.data as { periodFrom: string; periodTo: string }[];
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.periodTo >= '2026-11-01' && r.periodFrom <= '2026-11-30')).toBe(
      true,
    );
  });

  it('builds the monthly summary', async () => {
    const agent = await login(ctx, 'dilnoza.yusupova@bank.uz');
    const res = await agent.get('/reports/summary').expect(200);
    expect(res.body.data.months).toHaveLength(12);
    expect(res.body.data.yearToDate).toBe(
      res.body.data.months.reduce((s: number, m: { total: number }) => s + m.total, 0),
    );
    const list = await agent.get('/reports?type=MONTHLY&limit=3').expect(200);
    expect(list.body.data).toHaveLength(3);
    expect(list.body.data[0].periodFrom).toMatch(/^\d{4}-\d{2}-01$/);
  });
});
