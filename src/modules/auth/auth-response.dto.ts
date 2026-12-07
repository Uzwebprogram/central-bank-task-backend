import { ApiProperty } from '@nestjs/swagger';
import { ROLE_CODES, type RoleCode } from '../../shared';

export class SessionUserDto {
  @ApiProperty({ format: 'uuid', example: '7d9f3c1e-2b4a-4c8e-9f1d-5a6b7c8d9e0f' })
  id: string;

  @ApiProperty({ example: 'Admin' })
  firstName: string;

  @ApiProperty({ example: 'Bankov' })
  lastName: string;

  @ApiProperty({ example: 'admin@bank.uz' })
  email: string;

  @ApiProperty({ enum: ROLE_CODES, isArray: true, example: ['ADMIN'] })
  roles: RoleCode[];

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    example: '2026-12-06T08:30:00.000Z',
    description: 'Previous successful sign-in',
  })
  lastLoginAt: string | null;
}

export class SessionInfoDto {
  @ApiProperty({ type: SessionUserDto })
  user: SessionUserDto;

  @ApiProperty({
    example: 'q3Jx8m1Vb0Z9y5K2pT7wR4nL6sD1fH0c',
    description: 'Send it in the X-CSRF-Token header on POST, PATCH and DELETE',
  })
  csrfToken: string;

  @ApiProperty({ format: 'date-time', example: '2026-12-07T10:45:30.000Z' })
  expiresAt: string;
}

export class LogoutResultDto {
  @ApiProperty({
    type: String,
    nullable: true,
    example: null,
    description: 'Keycloak end-session page to open, only when BROWSER_LOGOUT is on',
  })
  redirectTo: string | null;
}

export class ActiveSessionDto {
  @ApiProperty({ example: '3fa85f6457174562', description: 'Short fingerprint of the session' })
  id: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/537.36 Chrome/131.0',
  })
  userAgent: string | null;

  @ApiProperty({ type: String, nullable: true, example: '84.54.70.12' })
  ip: string | null;

  @ApiProperty({ format: 'date-time', example: '2026-12-07T09:00:00.000Z' })
  createdAt: string;

  @ApiProperty({ format: 'date-time', example: '2026-12-07T10:15:00.000Z' })
  lastSeenAt: string;

  @ApiProperty({ example: true, description: 'The session this request came from' })
  current: boolean;
}

export class RevokedSessionsDto {
  @ApiProperty({ example: 2 })
  revoked: number;
}
