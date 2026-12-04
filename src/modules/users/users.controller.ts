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
import { ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode, RoleCode } from '../../shared';
import { CreateUserDto, ListUsersQueryDto, SetStatusDto, UpdateUserDto } from './dto/user.dto';
import { UsersService } from './users.service';

const uuid = new ParseUUIDPipe({
  exceptionFactory: () => new AppException(ErrorCode.USER_NOT_FOUND),
});

@ApiTags('users')
@Controller('users')
@Roles(RoleCode.ADMIN)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list(@Query() query: ListUsersQueryDto) {
    return this.users.list(query);
  }

  @Get('stats')
  stats() {
    return this.users.stats();
  }

  @Get(':id')
  get(@Param('id', uuid) id: string) {
    return this.users.get(id);
  }

  @Post()
  @ResponseMessage('messages.userCreated')
  create(
    @Body() dto: CreateUserDto,
    @CurrentUser() actor: Express.AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.users.create(dto, actor, req.ip);
  }

  @Patch(':id/status')
  async setStatus(
    @Param('id', uuid) id: string,
    @Body() dto: SetStatusDto,
    @CurrentUser() actor: Express.AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.users.setStatus(id, dto.isActive, actor, req.ip);
  }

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
