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
import { DailyPaymentsDto } from '../payments/payment-response.dto';
import { paymentTrend } from '../payments/payment-trend';
import { PaymentTrendQueryDto } from '../payments/payments.dto';
import { ListReportsQueryDto, ReportDto, ReportSummaryDto, SummaryQueryDto } from './reports.dto';

interface ReportRow {
  id: string;
  title: string;
  type: string;
  periodFrom: Date;
  periodTo: Date;
  total: string;
  unit: string;
  createdAt: Date;
}

const day = (d: Date) => d.toISOString().slice(0, 10);

@ApiTags('reports')
@Controller('reports')
@Roles(RoleCode.REPORTS)
export class ReportsController {
  constructor(@Inject(SQL) private readonly sql: Sql) {}

  @ApiOperation({ summary: 'List reports (REPORTS)' })
  @SessionAuth()
  @ApiOkEnvelope(ReportDto, { paginated: true })
  @ApiErrors('/api/v1/reports', ErrorCode.VALIDATION_ERROR, ...SESSION_ERRORS, ErrorCode.FORBIDDEN)
  @Get()
  async list(@Query() query: ListReportsQueryDto) {
    const sql = this.sql;
    const where = sql`
      TRUE
      ${query.type ? sql`AND type = ${query.type}` : sql``}
      ${query.year ? sql`AND extract(year FROM period_to) = ${query.year}` : sql``}
      ${query.from ? sql`AND period_to >= ${query.from}::date` : sql``}
      ${query.to ? sql`AND period_from <= ${query.to}::date` : sql``}`;
    const [{ total } = { total: 0 }] = await sql<{ total: number }[]>`
      SELECT count(*)::int AS total FROM reports WHERE ${where}`;
    const rows = await sql<ReportRow[]>`
      SELECT id, title, type, period_from, period_to, total, unit, created_at
      FROM reports WHERE ${where}
      ORDER BY period_to DESC, type
      LIMIT ${query.limit} OFFSET ${query.offset}`;
    return Paginated.of(
      rows.map((r) => ({
        ...r,
        periodFrom: day(r.periodFrom),
        periodTo: day(r.periodTo),
        total: Number(r.total),
        createdAt: r.createdAt.toISOString(),
      })),
      total,
      query,
    );
  }

  @ApiOperation({ summary: 'Monthly revenue, year to date and change against last year (REPORTS)' })
  @SessionAuth()
  @ApiOkEnvelope(ReportSummaryDto)
  @ApiErrors(
    '/api/v1/reports/summary',
    ErrorCode.VALIDATION_ERROR,
    ...SESSION_ERRORS,
    ErrorCode.FORBIDDEN,
  )
  @Get('summary')
  async summary(@Query() query: SummaryQueryDto) {
    const years = await this.sql<{ year: number }[]>`
      SELECT DISTINCT extract(year FROM period_from)::int AS year
      FROM reports WHERE type = 'MONTHLY' AND unit = 'UZS' ORDER BY year DESC`;
    const year = query.year ?? years[0]?.year ?? new Date().getFullYear();
    const rows = await this.sql<{ year: number; month: number; total: string }[]>`
      SELECT extract(year FROM period_from)::int AS year, extract(month FROM period_from)::int AS month, total
      FROM reports
      WHERE type = 'MONTHLY' AND unit = 'UZS' AND extract(year FROM period_from) IN (${year}, ${year - 1})`;
    const current = rows.filter((r) => r.year === year);
    const months = Array.from({ length: 12 }, (_, i) => ({
      month: i + 1,
      total: Number(current.find((r) => r.month === i + 1)?.total ?? 0),
    }));
    const covered = new Set(current.map((r) => r.month));
    const yearToDate = current.reduce((s, r) => s + Number(r.total), 0);
    const previous = rows
      .filter((r) => r.year === year - 1 && covered.has(r.month))
      .reduce((s, r) => s + Number(r.total), 0);
    return {
      year,
      months,
      yearToDate,
      yearOverYear: previous ? Math.round(((yearToDate - previous) / previous) * 1000) / 10 : null,
      availableYears: years.map((y) => y.year),
    };
  }

  @ApiOperation({ summary: 'Revenue per day, week, month or year in a date range (REPORTS)' })
  @SessionAuth()
  @ApiOkEnvelope(DailyPaymentsDto, { isArray: true })
  @ApiErrors(
    '/api/v1/reports/revenue',
    ErrorCode.VALIDATION_ERROR,
    ...SESSION_ERRORS,
    ErrorCode.FORBIDDEN,
  )
  @Get('revenue')
  revenue(@Query() query: PaymentTrendQueryDto) {
    return paymentTrend(this.sql, query);
  }
}
