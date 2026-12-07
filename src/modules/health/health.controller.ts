import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApiOkEnvelope } from '../../common/swagger/api-response.decorator';
import { HealthDto } from './health.dto';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import type { Sql } from '../../database/create-sql';
import { SQL } from '../../database/database.constants';

@ApiTags('health')
@Public()
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(@Inject(SQL) private readonly sql: Sql) {}

  @ApiOperation({ summary: 'Liveness and database check (public)' })
  @ApiOkEnvelope(HealthDto)
  @ApiResponse({ status: 503, description: 'Database is not reachable' })
  @Get()
  async check(): Promise<{ status: 'ok'; database: 'up' }> {
    try {
      await this.sql`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException();
    }
    return { status: 'ok', database: 'up' };
  }
}
