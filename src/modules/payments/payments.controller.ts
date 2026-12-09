import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiErrors,
  ApiOkEnvelope,
  SESSION_ERRORS,
  SessionAuth,
} from '../../common/swagger/api-response.decorator';

import { Roles } from '../../common/decorators/roles.decorator';
import { Paginated } from '../../common/dto/pagination.dto';
import type { Sql } from '../../database/create-sql';
import { SQL } from '../../database/database.constants';
import { ErrorCode, RoleCode } from '../../shared';
import { DailyPaymentsDto, PaymentDto, PaymentSummaryDto } from './payment-response.dto';
import {
  DailyPaymentsQueryDto,
  ListPaymentsQueryDto,
  PaymentFiltersDto,
  PaymentTrendQueryDto,
} from './payments.dto';
import { paymentTrend } from './payment-trend';

interface PaymentRow {
  id: string;
  reference: string;
  payerName: string;
  amount: string;
  currency: string;
  method: string;
  status: string;
  createdAt: Date;
}

@ApiTags('payments')
@Controller('payments')
@Roles(RoleCode.PAYMENT)
export class PaymentsController {
  constructor(@Inject(SQL) private readonly sql: Sql) {}

  private filters(f: PaymentFiltersDto & { status?: string }) {
    const sql = this.sql;
    const pattern = f.search ? `%${f.search.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
    return sql`
      TRUE
      ${f.status ? sql`AND status = ${f.status}` : sql``}
      ${f.method ? sql`AND method = ${f.method}` : sql``}
      ${pattern ? sql`AND (reference ILIKE ${pattern} OR payer_name ILIKE ${pattern})` : sql``}
      ${f.from ? sql`AND created_at >= ${f.from}::date` : sql``}
      ${f.to ? sql`AND created_at < ${f.to}::date + 1` : sql``}`;
  }

  @ApiOperation({ summary: 'List payments (PAYMENT)' })
  @SessionAuth()
  @ApiOkEnvelope(PaymentDto, { paginated: true })
  @ApiErrors('/api/v1/payments', ErrorCode.VALIDATION_ERROR, ...SESSION_ERRORS, ErrorCode.FORBIDDEN)
  @Get()
  async list(@Query() query: ListPaymentsQueryDto) {
    const where = this.filters(query);
    const [{ total } = { total: 0 }] = await this.sql<{ total: number }[]>`
      SELECT count(*)::int AS total FROM payments WHERE ${where}`;
    const rows = await this.sql<PaymentRow[]>`
      SELECT id, reference, payer_name, amount, currency, method, status, created_at
      FROM payments WHERE ${where}
      ORDER BY created_at ${query.order === 'asc' ? this.sql`ASC` : this.sql`DESC`}, id
      LIMIT ${query.limit} OFFSET ${query.offset}`;
    return Paginated.of(
      rows.map((r) => ({ ...r, amount: Number(r.amount), createdAt: r.createdAt.toISOString() })),
      total,
      query,
    );
  }

  @ApiOperation({ summary: 'Count and sum by status for the same filters (PAYMENT)' })
  @SessionAuth()
  @ApiOkEnvelope(PaymentSummaryDto)
  @ApiErrors(
    '/api/v1/payments/summary',
    ErrorCode.VALIDATION_ERROR,
    ...SESSION_ERRORS,
    ErrorCode.FORBIDDEN,
  )
  @Get('summary')
  async summary(@Query() query: PaymentFiltersDto) {
    const rows = await this.sql<{ status: string; count: number; amount: string }[]>`
      SELECT status, count(*)::int AS count, COALESCE(sum(amount), 0) AS amount
      FROM payments WHERE ${this.filters(query)}
      GROUP BY status`;
    const bucket = (status?: string) => {
      const list = status ? rows.filter((r) => r.status === status) : rows;
      return {
        count: list.reduce((s, r) => s + r.count, 0),
        amount: list.reduce((s, r) => s + Number(r.amount), 0),
      };
    };
    return {
      total: bucket(),
      byStatus: {
        SUCCESS: bucket('SUCCESS'),
        PENDING: bucket('PENDING'),
        CANCELLED: bucket('CANCELLED'),
      },
    };
  }

  @ApiOperation({ summary: 'One row per day for the last N days, Tashkent time (PAYMENT)' })
  @SessionAuth()
  @ApiOkEnvelope(DailyPaymentsDto, { isArray: true })
  @ApiErrors(
    '/api/v1/payments/daily',
    ErrorCode.VALIDATION_ERROR,
    ...SESSION_ERRORS,
    ErrorCode.FORBIDDEN,
  )
  @Get('daily')
  async daily(@Query() query: DailyPaymentsQueryDto) {
    const rows = await this.sql<{ date: string; count: number; success: number; amount: string }[]>`
      WITH days AS (
        SELECT generate_series(
          (now() AT TIME ZONE 'Asia/Tashkent')::date - (${query.days}::int - 1),
          (now() AT TIME ZONE 'Asia/Tashkent')::date,
          interval '1 day'
        )::date AS day
      )
      SELECT to_char(d.day, 'YYYY-MM-DD') AS date,
             count(p.id)::int AS count,
             count(p.id) FILTER (WHERE p.status = 'SUCCESS')::int AS success,
             COALESCE(sum(p.amount) FILTER (WHERE p.status = 'SUCCESS'), 0) AS amount
      FROM days d
      LEFT JOIN payments p ON (p.created_at AT TIME ZONE 'Asia/Tashkent')::date = d.day
      GROUP BY d.day
      ORDER BY d.day`;
    return rows.map((r) => ({ ...r, amount: Number(r.amount) }));
  }

  @ApiOperation({ summary: 'Payments per day, week, month or year in a date range (PAYMENT)' })
  @SessionAuth()
  @ApiOkEnvelope(DailyPaymentsDto, { isArray: true })
  @ApiErrors(
    '/api/v1/payments/trend',
    ErrorCode.VALIDATION_ERROR,
    ...SESSION_ERRORS,
    ErrorCode.FORBIDDEN,
  )
  @Get('trend')
  async trend(@Query() query: PaymentTrendQueryDto) {
    return paymentTrend(this.sql, query);
  }
}
