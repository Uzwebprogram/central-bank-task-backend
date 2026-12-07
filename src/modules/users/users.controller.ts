import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import {
  ApiErrors,
  ApiOkEnvelope,
  SESSION_ERRORS,
  SessionAuth,
  WRITE_ERRORS,
  WriteAuth,
} from '../../common/swagger/api-response.decorator';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode, RoleCode } from '../../shared';
import { CreateUserDto, ListUsersQueryDto, SetStatusDto, UpdateUserDto } from './dto/user.dto';
import { UsersService } from './users.service';
import { UserDto, UserStatsDto } from './dto/user-view.dto';

const E = ErrorCode;
const idParam = ApiParam({
  name: 'id',
  format: 'uuid',
  example: '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f',
});

const uuid = new ParseUUIDPipe({
  exceptionFactory: () => new AppException(ErrorCode.USER_NOT_FOUND),
});

@ApiTags('users')
@Controller('users')
@Roles(RoleCode.ADMIN)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @ApiOperation({
    summary: 'List users (ADMIN)',
    description: 'Search, filter, sort and paginate.',
  })
  @SessionAuth()
  @ApiOkEnvelope(UserDto, { paginated: true })
  @ApiErrors('/api/v1/users', E.VALIDATION_ERROR, ...SESSION_ERRORS, E.FORBIDDEN)
  @Get()
  list(@Query() query: ListUsersQueryDto) {
    return this.users.list(query);
  }

  @ApiOperation({ summary: 'User counts for the dashboard (ADMIN)' })
  @SessionAuth()
  @ApiOkEnvelope(UserStatsDto)
  @ApiErrors('/api/v1/users/stats', ...SESSION_ERRORS, E.FORBIDDEN)
  @Get('stats')
  stats() {
    return this.users.stats();
  }

  @ApiOperation({ summary: 'One user (ADMIN)' })
  @idParam
  @SessionAuth()
  @ApiOkEnvelope(UserDto)
  @ApiErrors(
    '/api/v1/users/1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f',
    ...SESSION_ERRORS,
    E.FORBIDDEN,
    E.USER_NOT_FOUND,
  )
  @Get(':id')
  get(@Param('id', uuid) id: string) {
    return this.users.get(id);
  }

  @ApiOperation({
    summary: 'Create a user (ADMIN)',
    description: 'Creates the account in Keycloak and the user with roles in the database.',
  })
  @WriteAuth()
  @ApiOkEnvelope(UserDto, { status: 201, description: 'Created', message: 'messages.userCreated' })
  @ApiErrors(
    '/api/v1/users',
    E.VALIDATION_ERROR,
    ...WRITE_ERRORS,
    E.FORBIDDEN,
    E.ADMIN_ROLE_NOT_ASSIGNABLE,
    E.ROLE_NOT_FOUND,
    E.EMAIL_TAKEN,
    E.IDENTITY_PROVIDER_ERROR,
  )
  @Post()
  @ResponseMessage('messages.userCreated')
  create(
    @Body() dto: CreateUserDto,
    @CurrentUser() actor: Express.AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.users.create(dto, actor, req.ip);
  }

  @ApiOperation({
    summary: 'Block or unblock a user (ADMIN)',
    description: 'Blocking also ends their sessions.',
  })
  @idParam
  @WriteAuth()
  @ApiOkEnvelope(UserDto)
  @ApiErrors(
    '/api/v1/users/1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f/status',
    E.VALIDATION_ERROR,
    ...WRITE_ERRORS,
    E.FORBIDDEN,
    E.CANNOT_MODIFY_SELF,
    E.USER_NOT_FOUND,
    E.IDENTITY_PROVIDER_ERROR,
  )
  @Patch(':id/status')
  async setStatus(
    @Param('id', uuid) id: string,
    @Body() dto: SetStatusDto,
    @CurrentUser() actor: Express.AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.users.setStatus(id, dto.isActive, actor, req.ip);
  }

  @ApiOperation({ summary: 'Edit a user (ADMIN)', description: 'Send only the fields to change.' })
  @idParam
  @WriteAuth()
  @ApiOkEnvelope(UserDto, { message: 'messages.userUpdated' })
  @ApiErrors(
    '/api/v1/users/1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f',
    E.VALIDATION_ERROR,
    ...WRITE_ERRORS,
    E.FORBIDDEN,
    E.ADMIN_ROLE_NOT_ASSIGNABLE,
    E.CANNOT_MODIFY_SELF,
    E.USER_NOT_FOUND,
    E.ROLE_NOT_FOUND,
    E.EMAIL_TAKEN,
    E.IDENTITY_PROVIDER_ERROR,
  )
  @Patch(':id')
  @ResponseMessage('messages.userUpdated')
  update(
    @Param('id', uuid) id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: Express.AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.users.update(id, dto, actor, req.ip);
  }

  @ApiOperation({
    summary: 'Delete a user (ADMIN)',
    description: 'Soft delete; the Keycloak account is removed.',
  })
  @idParam
  @WriteAuth()
  @ApiOkEnvelope(null, { message: 'messages.userDeleted' })
  @ApiErrors(
    '/api/v1/users/1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f',
    ...WRITE_ERRORS,
    E.FORBIDDEN,
    E.CANNOT_MODIFY_SELF,
    E.USER_NOT_FOUND,
  )
  @Delete(':id')
  @HttpCode(200)
  @ResponseMessage('messages.userDeleted')
  async remove(
    @Param('id', uuid) id: string,
    @CurrentUser() actor: Express.AuthenticatedUser,
    @Req() req: Request,
  ) {
    await this.users.remove(id, actor, req.ip);
    return null;
  }
}
