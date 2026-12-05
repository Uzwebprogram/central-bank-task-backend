import { Transform } from 'class-transformer';
import { IsIn, IsISO8601, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

export const LOG_METHODS = ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'] as const;
export const LOG_STATUSES = ['2xx', '4xx', '5xx'] as const;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class ListApiLogsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(LOG_METHODS, { message: 'validation.enum' })
  method?: (typeof LOG_METHODS)[number];

  @IsOptional()
  @IsIn(['true', 'false'], { message: 'validation.enum' })
  writesOnly?: 'true' | 'false';

  @IsOptional()
  @IsIn(LOG_STATUSES, { message: 'validation.enum' })
  status?: (typeof LOG_STATUSES)[number];

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100, { message: 'validation.invalid' })
  search?: string;

  @IsOptional()
  @Matches(DATE, { message: 'validation.date' })
  @IsISO8601({ strict: true }, { message: 'validation.date' })
  from?: string;

  @IsOptional()
  @Matches(DATE, { message: 'validation.date' })
  @IsISO8601({ strict: true }, { message: 'validation.date' })
  to?: string;
}
