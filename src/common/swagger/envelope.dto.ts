import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ErrorCode } from '../../shared';

export class PaginationMetaDto {
  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 10 })
  limit: number;

  @ApiProperty({ example: 42 })
  total: number;

  @ApiProperty({ example: 5 })
  totalPages: number;
}

export class FieldErrorDto {
  @ApiProperty({ example: 'email' })
  field: string;

  @ApiProperty({ example: "Email noto'g'ri formatda. Masalan: example@gmail.com" })
  message: string;
}

export class ErrorResponseDto {
  @ApiProperty({ example: false, enum: [false] })
  success: false;

  @ApiProperty({ example: 400 })
  statusCode: number;

  @ApiProperty({ enum: Object.values(ErrorCode), example: ErrorCode.VALIDATION_ERROR })
  code: ErrorCode;

  @ApiProperty({ example: "Ma'lumotlar noto'g'ri kiritilgan" })
  message: string;

  @ApiPropertyOptional({ type: [FieldErrorDto], description: 'Only for VALIDATION_ERROR' })
  details?: FieldErrorDto[];

  @ApiProperty({ example: '/api/v1/users' })
  path: string;

  @ApiProperty({ example: '2026-12-07T10:15:30.000Z' })
  timestamp: string;

  @ApiPropertyOptional({ example: 'b6f1c2d4-3e5a-4f7b-9c8d-1a2b3c4d5e6f' })
  requestId?: string;
}
