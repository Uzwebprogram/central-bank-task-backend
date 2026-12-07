import { ApiProperty } from '@nestjs/swagger';

export class ApiLogUserDto {
  @ApiProperty({ format: 'uuid', example: '7d9f3c1e-2b4a-4c8e-9f1d-5a6b7c8d9e0f' })
  id: string;

  @ApiProperty({ example: 'Admin Bankov' })
  name: string;

  @ApiProperty({ example: 'admin@bank.uz' })
  email: string;
}

export class ApiLogEntryDto {
  @ApiProperty({ example: '5012' })
  id: string;

  @ApiProperty({ type: ApiLogUserDto, nullable: true, description: 'null for anonymous requests' })
  user: ApiLogUserDto | null;

  @ApiProperty({ example: 'PATCH' })
  method: string;

  @ApiProperty({ example: '/api/v1/users/1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f/status' })
  path: string;

  @ApiProperty({ example: 200 })
  statusCode: number;

  @ApiProperty({ example: 38 })
  durationMs: number;

  @ApiProperty({ type: String, nullable: true, example: '84.54.70.12' })
  ip: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'Mozilla/5.0 (Macintosh) Chrome/131.0' })
  userAgent: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'b6f1c2d4-3e5a-4f7b-9c8d-1a2b3c4d5e6f' })
  requestId: string | null;

  @ApiProperty({ type: 'object', additionalProperties: true, example: {} })
  query: Record<string, unknown>;

  @ApiProperty({
    nullable: true,
    example: { isActive: false },
    description: 'Request body; passwords and tokens are masked',
  })
  body: unknown;

  @ApiProperty({ format: 'date-time', example: '2026-12-07T10:14:59.000Z' })
  createdAt: string;
}

export class HourlyStatDto {
  @ApiProperty({ format: 'date-time', example: '2026-12-07T10:00:00.000Z' })
  hour: string;

  @ApiProperty({ example: 57 })
  total: number;

  @ApiProperty({ example: 3, description: 'Responses with status 400 or higher' })
  errors: number;

  @ApiProperty({ example: 24 })
  avgMs: number;
}

export class TopPathDto {
  @ApiProperty({ example: 'GET' })
  method: string;

  @ApiProperty({ example: '/api/v1/users/:id' })
  path: string;

  @ApiProperty({ example: 41 })
  count: number;
}

export class ApiLogStatsDto {
  @ApiProperty({ type: [HourlyStatDto], description: 'Last 24 hours, oldest first' })
  hourly: HourlyStatDto[];

  @ApiProperty({ type: [TopPathDto], description: 'Six busiest endpoints in the last 24 hours' })
  topPaths: TopPathDto[];
}
