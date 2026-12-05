import { Inject, Injectable } from '@nestjs/common';
import { Paginated } from '../../common/dto/pagination.dto';
import type { Sql } from '../../database/create-sql';
import { SQL } from '../../database/database.constants';
import type { ListApiLogsQueryDto } from './api-logs.dto';

export interface ApiLogRecord {
  userId: string | null;
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
  ip: string | null;
  userAgent: string | null;
  requestId: string | null;
  query: unknown;
  body: unknown;
}

export interface ApiLogEntry {
  id: string;
  user: { id: string; name: string; email: string } | null;
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
  ip: string | null;
  userAgent: string | null;
  requestId: string | null;
  query: Record<string, unknown>;
  body: unknown;
  createdAt: string;
}

export interface ApiLogStats {
  hourly: { hour: string; total: number; errors: number; avgMs: number }[];
  topPaths: { method: string; path: string; count: number }[];
}

interface ApiLogRow extends Omit<ApiLogEntry, 'user' | 'createdAt'> {
  userId: string | null;
  userName: string | null;
  userEmail: string | null;
  createdAt: Date;
}

@Injectable()
export class ApiLogsService {
  constructor(@Inject(SQL) private readonly sql: Sql) {}

  async record(entry: ApiLogRecord): Promise<void> {
    const sql = this.sql;
    await sql`
      INSERT INTO api_logs (user_id, method, path, status_code, duration_ms, ip, user_agent,
                            request_id, query, body)
      VALUES (${entry.userId}, ${entry.method}, ${entry.path}, ${entry.statusCode},
              ${entry.durationMs}, ${entry.ip}, ${entry.userAgent}, ${entry.requestId},
              ${sql.json((entry.query ?? {}) as never)},
              ${entry.body === null || entry.body === undefined ? null : sql.json(entry.body as never)})`;
  }

  async list(q: ListApiLogsQueryDto): Promise<Paginated<ApiLogEntry>> {
    const sql = this.sql;
    const pattern = q.search ? `%${q.search.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
    const where = sql`
      TRUE
      ${q.method ? sql`AND l.method = ${q.method}` : sql``}
      ${q.writesOnly === 'true' ? sql`AND l.method <> 'GET'` : sql``}
      ${q.status ? sql`AND l.status_code / 100 = ${Number(q.status[0])}` : sql``}
      ${q.from ? sql`AND l.created_at >= ${q.from}::date` : sql``}
      ${q.to ? sql`AND l.created_at < ${q.to}::date + 1` : sql``}
      ${
        pattern
          ? sql`AND (l.path ILIKE ${pattern} OR host(l.ip) ILIKE ${pattern} OR u.email ILIKE ${pattern}
                     OR (u.first_name || ' ' || u.last_name) ILIKE ${pattern})`
          : sql``
      }`;

    const [{ total } = { total: 0 }] = await sql<{ total: number }[]>`
      SELECT count(*)::int AS total
      FROM api_logs l LEFT JOIN users u ON u.id = l.user_id
      WHERE ${where}`;
    const rows = await sql<ApiLogRow[]>`
      SELECT l.id::text, l.user_id, l.method, l.path, l.status_code, l.duration_ms,
             host(l.ip) AS ip, l.user_agent, l.request_id, l.query, l.body, l.created_at,
             u.first_name || ' ' || u.last_name AS user_name, u.email AS user_email
      FROM api_logs l LEFT JOIN users u ON u.id = l.user_id
      WHERE ${where}
      ORDER BY l.created_at DESC, l.id DESC
      LIMIT ${q.limit} OFFSET ${q.offset}`;

    return Paginated.of(
      rows.map(({ userId, userName, userEmail, createdAt, ...rest }) => ({
        ...rest,
        user:
          userId && userName && userEmail ? { id: userId, name: userName, email: userEmail } : null,
        createdAt: createdAt.toISOString(),
      })),
      total,
      q,
    );
  }

  async stats(): Promise<ApiLogStats> {
    const sql = this.sql;
    const hourly = await sql<{ hour: Date; total: number; errors: number; avgMs: number }[]>`
      WITH hours AS (
        SELECT generate_series(date_trunc('hour', now()) - interval '23 hours',
                               date_trunc('hour', now()), interval '1 hour') AS hour
      )
      SELECT h.hour,
             count(l.id)::int AS total,
             count(l.id) FILTER (WHERE l.status_code >= 400)::int AS errors,
             COALESCE(round(avg(l.duration_ms)), 0)::int AS avg_ms
      FROM hours h
      LEFT JOIN api_logs l
        ON l.created_at >= h.hour AND l.created_at < h.hour + interval '1 hour'
      GROUP BY h.hour
      ORDER BY h.hour`;
    const topPaths = await sql<{ method: string; path: string; count: number }[]>`
      SELECT method,
             regexp_replace(path, '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}',
                            ':id', 'g') AS path,
             count(*)::int AS count
      FROM api_logs
      WHERE created_at >= now() - interval '24 hours'
      GROUP BY 1, 2
      ORDER BY count DESC, path
      LIMIT 6`;
    return {
      hourly: hourly.map((r) => ({ ...r, hour: r.hour.toISOString() })),
      topPaths,
    };
  }
}
