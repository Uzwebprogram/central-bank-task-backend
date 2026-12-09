import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

export const PAYMENT_STATUSES = ['SUCCESS', 'PENDING', 'CANCELLED'] as const;
export const PAYMENT_METHODS = ['CARD', 'TRANSFER', 'CASH'] as const;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class PaymentFiltersDto {
  @ApiPropertyOptional({ enum: PAYMENT_METHODS })
  @IsOptional()
  @IsIn(PAYMENT_METHODS, { message: 'validation.enum' })
  method?: (typeof PAYMENT_METHODS)[number];

  @ApiPropertyOptional({
    maxLength: 100,
    example: 'PAY-2026',
    description: 'Reference or payer name',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100, { message: 'validation.invalid' })
  search?: string;

  @ApiPropertyOptional({
    format: 'date',
    example: '2026-12-01',
    description: 'From this day, inclusive',
  })
  @IsOptional()
  @Matches(DATE, { message: 'validation.date' })
  @IsISO8601({ strict: true }, { message: 'validation.date' })
  from?: string;

  @ApiPropertyOptional({
    format: 'date',
    example: '2026-12-07',
    description: 'Up to this day, inclusive',
  })
  @IsOptional()
  @Matches(DATE, { message: 'validation.date' })
  @IsISO8601({ strict: true }, { message: 'validation.date' })
  to?: string;
}

export class ListPaymentsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: PAYMENT_STATUSES })
  @IsOptional()
  @IsIn(PAYMENT_STATUSES, { message: 'validation.enum' })
  status?: (typeof PAYMENT_STATUSES)[number];

  @ApiPropertyOptional({ enum: PAYMENT_METHODS })
  @IsOptional()
  @IsIn(PAYMENT_METHODS, { message: 'validation.enum' })
  method?: (typeof PAYMENT_METHODS)[number];

  @ApiPropertyOptional({
    maxLength: 100,
    example: 'PAY-2026',
    description: 'Reference or payer name',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100, { message: 'validation.invalid' })
  search?: string;

  @ApiPropertyOptional({
    format: 'date',
    example: '2026-12-01',
    description: 'From this day, inclusive',
  })
  @IsOptional()
  @Matches(DATE, { message: 'validation.date' })
  @IsISO8601({ strict: true }, { message: 'validation.date' })
  from?: string;

  @ApiPropertyOptional({
    format: 'date',
    example: '2026-12-07',
    description: 'Up to this day, inclusive',
  })
  @IsOptional()
  @Matches(DATE, { message: 'validation.date' })
  @IsISO8601({ strict: true }, { message: 'validation.date' })
  to?: string;
}

export class DailyPaymentsQueryDto {
  @ApiPropertyOptional({ minimum: 7, maximum: 90, default: 30, example: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'validation.invalid' })
  @Min(7, { message: 'validation.invalid' })
  @Max(90, { message: 'validation.invalid' })
  days: number = 30;
}

export const TREND_PERIODS = ['day', 'week', 'month', 'year'] as const;
export type TrendPeriod = (typeof TREND_PERIODS)[number];

export class PaymentTrendQueryDto {
  @ApiPropertyOptional({ enum: TREND_PERIODS, default: 'day', description: 'Size of one point' })
  @IsOptional()
  @IsIn(TREND_PERIODS, { message: 'validation.enum' })
  period: TrendPeriod = 'day';

  @ApiPropertyOptional({
    format: 'date',
    example: '2026-11-01',
    description: 'From this day, inclusive. Default depends on the period',
  })
  @IsOptional()
  @Matches(DATE, { message: 'validation.date' })
  @IsISO8601({ strict: true }, { message: 'validation.date' })
  from?: string;

  @ApiPropertyOptional({
    format: 'date',
    example: '2026-12-09',
    description: 'Up to this day, inclusive. Default is today (Tashkent)',
  })
  @IsOptional()
  @Matches(DATE, { message: 'validation.date' })
  @IsISO8601({ strict: true }, { message: 'validation.date' })
  to?: string;
}
