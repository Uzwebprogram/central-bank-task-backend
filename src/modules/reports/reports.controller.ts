import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Paginated, PaginationQueryDto } from '../../common/dto/pagination.dto';
import type { Sql } from '../../database/create-sql';
import { SQL } from '../../database/database.constants';
import { RoleCode } from '../../shared';

export class ListReportsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['MONTHLY', 'QUARTERLY', 'YEARLY'], { message: 'validation.enum' })
  type?: 'MONTHLY' | 'QUARTERLY' | 'YEARLY';

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'validation.year' })
  @Min(2000, { message: 'validation.year' })
  @Max(2100, { message: 'validation.year' })
  year?: number;
}

export class SummaryQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'validation.year' })
  @Min(2000, { message: 'validation.year' })
  @Max(2100, { message: 'validation.year' })
  year?: number;
}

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

  @Get()
  async list(@Query() query: ListReportsQueryDto) {
    const sql = this.sql;
    const where = sql`
      TRUE
      ${query.type ? sql`AND type = ${query.type}` : sql``}
      ${query.year ? sql`AND extract(year FROM period_to) = ${query.year}` : sql``}`;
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
}
