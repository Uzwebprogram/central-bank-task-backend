import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { RoleCode } from '../../shared';
import { AuditService } from './audit.service';

@ApiTags('audit')
@Controller('audit-logs')
@Roles(RoleCode.ADMIN)
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  list(@Query() query: PaginationQueryDto) {
    return this.audit.list(query.page, query.limit);
  }
}
