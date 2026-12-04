import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { Paginated } from '../../common/dto/pagination.dto';
import type { Sql } from '../../database/create-sql';
import { SQL } from '../../database/database.constants';
import { RoleCode } from '../../shared';
import { ListPaymentsQueryDto, PaymentFiltersDto } from './payments.dto';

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
}
