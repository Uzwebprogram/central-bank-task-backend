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
