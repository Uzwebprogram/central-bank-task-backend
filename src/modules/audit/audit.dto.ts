import { ApiProperty } from '@nestjs/swagger';

const ACTIONS = [
  'user.create',
  'user.update',
  'user.roles',
  'user.block',
  'user.activate',
  'user.delete',
  'auth.login',
  'auth.logout',
  'auth.sessions_revoked',
];

export class AuditActorDto {
  @ApiProperty({ format: 'uuid', example: '7d9f3c1e-2b4a-4c8e-9f1d-5a6b7c8d9e0f' })
  id: string;

  @ApiProperty({ example: 'Admin Bankov' })
  name: string;
}

export class AuditEntryDto {
  @ApiProperty({ example: '128' })
  id: string;

  @ApiProperty({ enum: ACTIONS, example: 'user.block' })
  action: string;

  @ApiProperty({ type: AuditActorDto, nullable: true })
  actor: AuditActorDto | null;

  @ApiProperty({ enum: ['user', 'session'], example: 'user' })
  entity: string;

  @ApiProperty({ type: String, nullable: true, example: '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f' })
  entityId: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: "O'tkir Karimov",
    description: 'Name of the user acted on',
  })
  target: string | null;

  @ApiProperty({ type: 'object', additionalProperties: true, example: { isActive: false } })
  payload: Record<string, unknown>;

  @ApiProperty({ format: 'date-time', example: '2026-12-07T10:00:00.000Z' })
  createdAt: string;
}
