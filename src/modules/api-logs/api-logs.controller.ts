import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiErrors,
  ApiOkEnvelope,
  SESSION_ERRORS,
  SessionAuth,
} from '../../common/swagger/api-response.decorator';

import { Roles } from '../../common/decorators/roles.decorator';
import { ErrorCode, RoleCode } from '../../shared';
import { ApiLogEntryDto, ApiLogStatsDto } from './api-logs-response.dto';
import { ListApiLogsQueryDto } from './api-logs.dto';
import { ApiLogsService } from './api-logs.service';

@ApiTags('api-logs')
@Controller('api-logs')
@Roles(RoleCode.ADMIN)
export class ApiLogsController {
  constructor(private readonly apiLogs: ApiLogsService) {}

  @ApiOperation({ summary: 'Request log, newest first (ADMIN)' })
  @SessionAuth()
  @ApiOkEnvelope(ApiLogEntryDto, { paginated: true })
  @ApiErrors('/api/v1/api-logs', ErrorCode.VALIDATION_ERROR, ...SESSION_ERRORS, ErrorCode.FORBIDDEN)
  @Get()
  list(@Query() query: ListApiLogsQueryDto) {
    return this.apiLogs.list(query);
  }

  @ApiOperation({
    summary: 'Requests per hour and busiest endpoints for the last 24 hours (ADMIN)',
  })
  @SessionAuth()
  @ApiOkEnvelope(ApiLogStatsDto)
  @ApiErrors('/api/v1/api-logs/stats', ...SESSION_ERRORS, ErrorCode.FORBIDDEN)
  @Get('stats')
  stats() {
    return this.apiLogs.stats();
  }
}
