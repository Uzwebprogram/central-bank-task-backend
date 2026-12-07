import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiErrors,
  ApiOkEnvelope,
  SESSION_ERRORS,
  SessionAuth,
} from '../../common/swagger/api-response.decorator';

import { Roles } from '../../common/decorators/roles.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { ErrorCode, RoleCode } from '../../shared';
import { AuditEntryDto } from './audit.dto';
import { AuditService } from './audit.service';

@ApiTags('audit')
@Controller('audit-logs')
@Roles(RoleCode.ADMIN)
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @ApiOperation({ summary: 'Audit log of user and session changes, newest first (ADMIN)' })
  @SessionAuth()
  @ApiOkEnvelope(AuditEntryDto, { paginated: true })
  @ApiErrors(
    '/api/v1/audit-logs',
    ErrorCode.VALIDATION_ERROR,
    ...SESSION_ERRORS,
    ErrorCode.FORBIDDEN,
  )
  @Get()
  list(@Query() query: PaginationQueryDto) {
    return this.audit.list(query.page, query.limit);
  }
}
