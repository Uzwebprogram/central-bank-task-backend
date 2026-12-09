import { AppException } from '../../common/errors/app.exception';
import type { Sql } from '../../database/create-sql';
import { ErrorCode } from '../../shared';
import type { PaymentTrendQueryDto, TrendPeriod } from './payments.dto';

const TREND_DEFAULT: Record<TrendPeriod, { back: number; unit: 'day' | 'month' }> = {
  day: { back: 29, unit: 'day' },
  week: { back: 7 * 11, unit: 'day' },
  month: { back: 11, unit: 'month' },
  year: { back: 12 * 4, unit: 'month' },
};
const TREND_MAX_POINTS = 400;
const DAY_MS = 86_400_000;

const tashkentToday = () => new Date(Date.now() + 5 * 3_600_000).toISOString().slice(0, 10);

function shiftDate(date: string, back: number, unit: 'day' | 'month'): string {
  const d = new Date(`${date}T00:00:00Z`);
  if (unit === 'day') d.setUTCDate(d.getUTCDate() - back);
  else d.setUTCMonth(d.getUTCMonth() - back, 1);
  return d.toISOString().slice(0, 10);
}

function pointCount(from: string, to: string, period: TrendPeriod): number {
  const days = (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;
  const per = { day: 1, week: 7, month: 28, year: 365 }[period];
  return Math.ceil(days / per);
}

export interface TrendPoint {
  date: string;
  count: number;
  success: number;
  amount: number;
}

export async function paymentTrend(sql: Sql, query: PaymentTrendQueryDto): Promise<TrendPoint[]> {
  const period = query.period ?? 'day';
  const to = query.to ?? tashkentToday();
  const def = TREND_DEFAULT[period];
  const from = query.from ?? shiftDate(to, def.back, def.unit);
  if (from > to) {
    throw new AppException(ErrorCode.VALIDATION_ERROR, [
      { field: 'from', message: 'validation.invalid' },
    ]);
  }
  if (pointCount(from, to, period) > TREND_MAX_POINTS) {
    throw new AppException(ErrorCode.VALIDATION_ERROR, [
      { field: 'period', message: 'validation.invalid' },
    ]);
  }
  const step = `1 ${period}`;
  const rows = await sql<{ date: string; count: number; success: number; amount: string }[]>`
    WITH buckets AS (
      SELECT generate_series(
        date_trunc(${period}, ${from}::date),
        date_trunc(${period}, ${to}::date),
        ${step}::interval
      )::date AS start
    ),
    picked AS (
      SELECT date_trunc(${period}, (created_at AT TIME ZONE 'Asia/Tashkent')::date)::date AS start,
             status, amount, id
      FROM payments
      WHERE (created_at AT TIME ZONE 'Asia/Tashkent')::date BETWEEN ${from}::date AND ${to}::date
    )
    SELECT to_char(b.start, 'YYYY-MM-DD') AS date,
           count(p.id)::int AS count,
           count(p.id) FILTER (WHERE p.status = 'SUCCESS')::int AS success,
           COALESCE(sum(p.amount) FILTER (WHERE p.status = 'SUCCESS'), 0) AS amount
    FROM buckets b
    LEFT JOIN picked p ON p.start = b.start
    GROUP BY b.start
    ORDER BY b.start`;
  return rows.map((r) => ({ ...r, amount: Number(r.amount) }));
}
