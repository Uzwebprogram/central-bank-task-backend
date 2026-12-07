import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsISO8601, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

export const LOG_METHODS = ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'] as const;
export const LOG_STATUSES = ['2xx', '4xx', '5xx'] as const;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class ListApiLogsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: LOG_METHODS })
  @IsOptional()
  @IsIn(LOG_METHODS, { message: 'validation.enum' })
  method?: (typeof LOG_METHODS)[number];

  @ApiPropertyOptional({
    enum: ['true', 'false'],
    description: 'Only requests that change data (everything except GET)',
  })
  @IsOptional()
  @IsIn(['true', 'false'], { message: 'validation.enum' })
  writesOnly?: 'true' | 'false';

  @ApiPropertyOptional({ enum: LOG_STATUSES })
  @IsOptional()
  @IsIn(LOG_STATUSES, { message: 'validation.enum' })
  status?: (typeof LOG_STATUSES)[number];

  @ApiPropertyOptional({
    maxLength: 100,
    example: 'admin@bank.uz',
    description: 'User name, email, path or IP',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100, { message: 'validation.invalid' })
  search?: string;

  @ApiPropertyOptional({ format: 'date', example: '2026-12-01' })
  @IsOptional()
  @Matches(DATE, { message: 'validation.date' })
  @IsISO8601({ strict: true }, { message: 'validation.date' })
  from?: string;

  @ApiPropertyOptional({ format: 'date', example: '2026-12-07' })
  @IsOptional()
  @Matches(DATE, { message: 'validation.date' })
  @IsISO8601({ strict: true }, { message: 'validation.date' })
  to?: string;
}
