import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import type { PaginationMeta } from '../../shared';

export class PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'validation.page' })
  @Min(1, { message: 'validation.page' })
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'validation.limit' })
  @Min(1, { message: 'validation.limit' })
  @Max(100, { message: 'validation.limit' })
  limit: number = 10;

  @IsOptional()
  @IsIn(['asc', 'desc'], { message: 'validation.order' })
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
