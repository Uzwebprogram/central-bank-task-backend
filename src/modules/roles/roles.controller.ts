import { Controller, Get, Inject } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Sql } from '../../database/create-sql';
import { SQL } from '../../database/database.constants';

@ApiTags('roles')
@Controller('roles')
export class RolesController {
  constructor(@Inject(SQL) private readonly sql: Sql) {}

  @Get()
  list() {
    return this.sql`SELECT id, code, name, description, is_system FROM roles ORDER BY id`;
  }
}
