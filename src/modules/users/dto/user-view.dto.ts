import { ApiProperty } from '@nestjs/swagger';
import { ROLE_CODES, type RoleCode } from '../../../shared';

export class UserRoleDto {
  @ApiProperty({ example: 2 })
  id: number;

  @ApiProperty({ enum: ROLE_CODES, example: 'PAYMENT' })
  code: RoleCode;

  @ApiProperty({ example: "To'lovlar" })
  name: string;
}

export class UserDto {
  @ApiProperty({ format: 'uuid', example: '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f' })
  id: string;

  @ApiProperty({ example: "O'tkir" })
  firstName: string;

  @ApiProperty({ example: 'Karimov' })
  lastName: string;

  @ApiProperty({ example: 'otkir.k@bank.uz' })
  email: string;

  @ApiProperty({ example: true, description: 'false when blocked' })
  isActive: boolean;

  @ApiProperty({ example: false, description: 'Seeded administrator; cannot be changed' })
  isSystem: boolean;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    example: '2026-12-06T08:30:00.000Z',
  })
  lastLoginAt: string | null;

  @ApiProperty({ format: 'date-time', example: '2026-11-20T12:00:00.000Z' })
  createdAt: string;

  @ApiProperty({ type: [UserRoleDto] })
  roles: UserRoleDto[];
}

export class UsersByRoleDto {
  @ApiProperty({ example: 1 })
  ADMIN: number;

  @ApiProperty({ example: 6 })
  PAYMENT: number;

  @ApiProperty({ example: 4 })
  REPORTS: number;
}

export class UserStatsDto {
  @ApiProperty({ example: 10 })
  total: number;

  @ApiProperty({ example: 8 })
  active: number;

  @ApiProperty({ example: 2 })
  blocked: number;

  @ApiProperty({ type: UsersByRoleDto })
  byRole: UsersByRoleDto;
}
