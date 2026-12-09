import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsOptional, Matches, Max, Min } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

export const REPORT_TYPES = ['MONTHLY', 'QUARTERLY', 'YEARLY'] as const;

export class ListReportsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: REPORT_TYPES })
  @IsOptional()
  @IsIn(REPORT_TYPES, { message: 'validation.enum' })
  type?: (typeof REPORT_TYPES)[number];

  @ApiPropertyOptional({
    minimum: 2000,
    maximum: 2100,
    example: 2026,
    description: 'Year the period ends in',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'validation.year' })
  @Min(2000, { message: 'validation.year' })
  @Max(2100, { message: 'validation.year' })
  year?: number;

  @ApiPropertyOptional({
    format: 'date',
    example: '2026-01-01',
    description: 'Only reports whose period ends on or after this day',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'validation.date' })
  @IsISO8601({ strict: true }, { message: 'validation.date' })
  from?: string;

  @ApiPropertyOptional({
    format: 'date',
    example: '2026-12-31',
    description: 'Only reports whose period starts on or before this day',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'validation.date' })
  @IsISO8601({ strict: true }, { message: 'validation.date' })
  to?: string;
}

export class SummaryQueryDto {
  @ApiPropertyOptional({
    minimum: 2000,
    maximum: 2100,
    example: 2026,
    description: 'Defaults to the latest year that has reports',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'validation.year' })
  @Min(2000, { message: 'validation.year' })
  @Max(2100, { message: 'validation.year' })
  year?: number;
}

export class ReportDto {
  @ApiProperty({ format: 'uuid', example: '4e5f6a7b-8c9d-4e0f-a1b2-c3d4e5f6a7b8' })
  id: string;

  @ApiProperty({ example: 'Noyabr oylik tushum hisoboti' })
  title: string;

  @ApiProperty({ enum: REPORT_TYPES, example: 'MONTHLY' })
  type: string;

  @ApiProperty({ format: 'date', example: '2026-11-01' })
  periodFrom: string;

  @ApiProperty({ format: 'date', example: '2026-11-30' })
  periodTo: string;

  @ApiProperty({ example: 812000000 })
  total: number;

  @ApiProperty({ example: 'UZS' })
  unit: string;

  @ApiProperty({ format: 'date-time', example: '2026-12-01T00:00:00.000Z' })
  createdAt: string;
}

export class MonthTotalDto {
  @ApiProperty({ minimum: 1, maximum: 12, example: 11 })
  month: number;

  @ApiProperty({ example: 812000000, description: 'Revenue, UZS; 0 when there is no report' })
  total: number;
}

export class ReportSummaryDto {
  @ApiProperty({ example: 2026 })
  year: number;

  @ApiProperty({ type: [MonthTotalDto], description: 'Always 12 items, January first' })
  months: MonthTotalDto[];

  @ApiProperty({ example: 8450000000 })
  yearToDate: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 12.4,
    description: 'Change in percent against the same months last year; null without data',
  })
  yearOverYear: number | null;

  @ApiProperty({ type: [Number], example: [2026, 2025] })
  availableYears: number[];
}
