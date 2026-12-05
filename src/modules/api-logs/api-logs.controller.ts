import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleCode } from '../../shared';
import { ListApiLogsQueryDto } from './api-logs.dto';
import { ApiLogsService } from './api-logs.service';

@ApiTags('api-logs')
@Controller('api-logs')
@Roles(RoleCode.ADMIN)
export class ApiLogsController {
  constructor(private readonly apiLogs: ApiLogsService) {}

  @Get()
  list(@Query() query: ListApiLogsQueryDto) {
    return this.apiLogs.list(query);
  }

  @Get('stats')
  stats() {
    return this.apiLogs.stats();
  }
}
