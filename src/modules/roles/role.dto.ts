import { ApiProperty } from '@nestjs/swagger';
import { ROLE_CODES, type RoleCode } from '../../shared';

export class RoleDto {
  @ApiProperty({ example: 2 })
  id: number;

  @ApiProperty({ enum: ROLE_CODES, example: 'PAYMENT' })
  code: RoleCode;

  @ApiProperty({ example: "To'lovlar" })
  name: string;

  @ApiProperty({ type: String, nullable: true, example: "To'lovlar ro'yxatini ko'rish" })
  description: string | null;

  @ApiProperty({ example: false, description: 'ADMIN is a system role and cannot be assigned' })
  isSystem: boolean;
}
