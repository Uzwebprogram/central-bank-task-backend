import { ApiProperty } from '@nestjs/swagger';
import { PAYMENT_METHODS, PAYMENT_STATUSES } from './payments.dto';

export class PaymentDto {
  @ApiProperty({ format: 'uuid', example: '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d' })
  id: string;

  @ApiProperty({ example: 'PAY-2026-0142' })
  reference: string;

  @ApiProperty({ example: 'Aliyev Jasur' })
  payerName: string;

  @ApiProperty({ example: 1250000 })
  amount: number;

  @ApiProperty({ example: 'UZS' })
  currency: string;

  @ApiProperty({ enum: PAYMENT_METHODS, example: 'CARD' })
  method: string;

  @ApiProperty({ enum: PAYMENT_STATUSES, example: 'SUCCESS' })
  status: string;

  @ApiProperty({ format: 'date-time', example: '2026-12-07T09:12:00.000Z' })
  createdAt: string;
}

export class PaymentBucketDto {
  @ApiProperty({ example: 120 })
  count: number;

  @ApiProperty({ example: 184500000 })
  amount: number;
}

export class PaymentsByStatusDto {
  @ApiProperty({ type: PaymentBucketDto })
  SUCCESS: PaymentBucketDto;

  @ApiProperty({ type: PaymentBucketDto })
  PENDING: PaymentBucketDto;

  @ApiProperty({ type: PaymentBucketDto })
  CANCELLED: PaymentBucketDto;
}

export class PaymentSummaryDto {
  @ApiProperty({ type: PaymentBucketDto })
  total: PaymentBucketDto;

  @ApiProperty({ type: PaymentsByStatusDto })
  byStatus: PaymentsByStatusDto;
}

export class DailyPaymentsDto {
  @ApiProperty({ example: '2026-12-07', description: 'Day in Tashkent time' })
  date: string;

  @ApiProperty({ example: 14, description: 'All payments that day' })
  count: number;

  @ApiProperty({ example: 11, description: 'Successful payments' })
  success: number;

  @ApiProperty({ example: 16750000, description: 'Sum of successful payments, UZS' })
  amount: number;
}
