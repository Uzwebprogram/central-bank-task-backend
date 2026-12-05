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
  @IsOptional()
  @IsIn(PAYMENT_METHODS, { message: 'validation.enum' })
  method?: (typeof PAYMENT_METHODS)[number];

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

export class ListPaymentsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(PAYMENT_STATUSES, { message: 'validation.enum' })
  status?: (typeof PAYMENT_STATUSES)[number];

  @IsOptional()
  @IsIn(PAYMENT_METHODS, { message: 'validation.enum' })
  method?: (typeof PAYMENT_METHODS)[number];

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

export class DailyPaymentsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'validation.invalid' })
  @Min(7, { message: 'validation.invalid' })
  @Max(90, { message: 'validation.invalid' })
  days: number = 30;
}
