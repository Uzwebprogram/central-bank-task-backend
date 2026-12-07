import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiErrors,
  ApiOkEnvelope,
  SESSION_ERRORS,
  SessionAuth,
} from '../../common/swagger/api-response.decorator';
import { RoleDto } from './role.dto';
import type { Sql } from '../../database/create-sql';
import { SQL } from '../../database/database.constants';

@ApiTags('roles')
@Controller('roles')
export class RolesController {
  constructor(@Inject(SQL) private readonly sql: Sql) {}

  @ApiOperation({ summary: 'Role catalogue (any signed-in user)' })
  @SessionAuth()
  @ApiOkEnvelope(RoleDto, { isArray: true })
  @ApiErrors('/api/v1/roles', ...SESSION_ERRORS)
  @Get()
  list() {
    return this.sql`SELECT id, code, name, description, is_system FROM roles ORDER BY id`;
  }
}
