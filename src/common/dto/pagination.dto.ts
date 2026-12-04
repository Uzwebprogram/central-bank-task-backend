import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import type { PaginationMeta } from '../../shared';

export class PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: "page butun son bo'lishi kerak" })
  @Min(1, { message: "page kamida 1 bo'lishi kerak" })
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: "limit butun son bo'lishi kerak" })
  @Min(1, { message: "limit kamida 1 bo'lishi kerak" })
  @Max(100, { message: 'limit 100 dan oshmasligi kerak' })
  limit: number = 10;

  @IsOptional()
  @IsIn(['asc', 'desc'], { message: "order faqat asc yoki desc bo'lishi mumkin" })
  order: 'asc' | 'desc' = 'desc';

  get offset(): number {
    return (this.page - 1) * this.limit;
  }
}

export class Paginated<T> {
  constructor(
    readonly items: T[],
    readonly meta: PaginationMeta,
  ) {}

  static of<T>(
    items: T[],
    total: number,
    query: Pick<PaginationQueryDto, 'page' | 'limit'>,
  ): Paginated<T> {
    return new Paginated(items, {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    });
  }
}
