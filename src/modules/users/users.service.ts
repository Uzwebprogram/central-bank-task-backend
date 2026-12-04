import { Inject, Injectable, Logger } from '@nestjs/common';
import { Paginated } from '../../common/dto/pagination.dto';
import { AppException } from '../../common/errors/app.exception';
import type { Sql } from '../../database/create-sql';
import { SQL } from '../../database/database.constants';
import { ErrorCode, RoleCode } from '../../shared';
import { AuditService } from '../audit/audit.service';
import { SessionsService } from '../auth/sessions.service';
import { IdentityError } from '../identity/keycloak-admin.client';
import { IDENTITY_ADMIN, type IdentityAdmin } from '../identity/identity.module';
import type {
  CreateUserDto,
  ListUsersQueryDto,
  UpdateUserDto,
  UserSortField,
} from './dto/user.dto';

export interface UserView {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  isActive: boolean;
  isSystem: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  roles: { id: number; code: RoleCode; name: string }[];
}

export interface UserStats {
  total: number;
  active: number;
  blocked: number;
  byRole: Record<RoleCode, number>;
}

interface UserRow {
  id: string;
  keycloakId: string;
  firstName: string;
  lastName: string;
  email: string;
  isActive: boolean;
  isSystem: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  roles: { id: number; code: RoleCode; name: string }[];
}

const SORT_SQL: Record<UserSortField, string> = {
  name: 'u.first_name || u.last_name',
  email: 'u.email',
  createdAt: 'u.created_at',
  lastLoginAt: 'u.last_login_at',
};

type Actor = Express.AuthenticatedUser;

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(IDENTITY_ADMIN) private readonly identity: IdentityAdmin,
    private readonly sessions: SessionsService,
    private readonly audit: AuditService,
  ) {}

  private toView(row: UserRow): UserView {
    return {
      id: row.id,
      firstName: row.firstName,
      lastName: row.lastName,
      email: row.email,
      isActive: row.isActive,
      isSystem: row.isSystem,
      lastLoginAt: row.lastLoginAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      roles: row.roles,
    };
  }

  private rolesJson(sql: Sql) {
    return sql`
      COALESCE((
        SELECT json_agg(json_build_object('id', r.id, 'code', r.code, 'name', r.name) ORDER BY r.id)
        FROM user_roles ur JOIN roles r ON r.id = ur.role_id
        WHERE ur.user_id = u.id
      ), '[]'::json) AS roles`;
  }

  async list(query: ListUsersQueryDto): Promise<Paginated<UserView>> {
    const sql = this.sql;
    const pattern = query.search ? `%${query.search.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
    const where = sql`
      u.deleted_at IS NULL
      ${pattern ? sql`AND (u.first_name || ' ' || u.last_name ILIKE ${pattern} OR u.email ILIKE ${pattern})` : sql``}
      ${query.status ? sql`AND u.is_active = ${query.status === 'active'}` : sql``}
      ${
        query.role
          ? sql`AND EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
                            WHERE ur.user_id = u.id AND r.code = ${query.role})`
          : sql``
      }`;
    const [{ total } = { total: 0 }] = await sql<{ total: number }[]>`
      SELECT count(*)::int AS total FROM users u WHERE ${where}`;
    const orderBy = sql.unsafe(
      `${SORT_SQL[query.sortBy]} ${query.order === 'asc' ? 'ASC' : 'DESC'} NULLS LAST, u.id`,
    );
    const rows = await sql<UserRow[]>`
      SELECT u.id, u.keycloak_id::text, u.first_name, u.last_name, u.email::text, u.is_active, u.is_system,
             u.last_login_at, u.created_at, ${this.rolesJson(sql)}
      FROM users u
      WHERE ${where}
      ORDER BY ${orderBy}
      LIMIT ${query.limit} OFFSET ${query.offset}`;
    return Paginated.of(
      rows.map((r) => this.toView(r)),
      total,
      query,
    );
  }

  async stats(): Promise<UserStats> {
    const [counts] = await this.sql<{ total: number; active: number }[]>`
      SELECT count(*)::int AS total, count(*) FILTER (WHERE is_active)::int AS active
      FROM users WHERE deleted_at IS NULL`;
    const byRoleRows = await this.sql<{ code: RoleCode; count: number }[]>`
      SELECT r.code, count(u.id)::int AS count
      FROM roles r
      LEFT JOIN user_roles ur ON ur.role_id = r.id
      LEFT JOIN users u ON u.id = ur.user_id AND u.deleted_at IS NULL
      GROUP BY r.code`;
    const byRole = { ADMIN: 0, PAYMENT: 0, REPORTS: 0 } as Record<RoleCode, number>;
    for (const row of byRoleRows) byRole[row.code] = row.count;
    const total = counts?.total ?? 0;
    const active = counts?.active ?? 0;
    return { total, active, blocked: total - active, byRole };
  }

  private async findRow(id: string, sql: Sql = this.sql, lock = false): Promise<UserRow> {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppException(ErrorCode.USER_NOT_FOUND);
    const [row] = await sql<UserRow[]>`
      SELECT u.id, u.keycloak_id::text, u.first_name, u.last_name, u.email::text, u.is_active, u.is_system,
             u.last_login_at, u.created_at, ${this.rolesJson(sql)}
      FROM users u
      WHERE u.id = ${id} AND u.deleted_at IS NULL
      ${lock ? sql`FOR UPDATE` : sql``}`;
    if (!row) throw new AppException(ErrorCode.USER_NOT_FOUND);
    return row;
  }

  async get(id: string): Promise<UserView> {
    return this.toView(await this.findRow(id));
  }

  private async checkRoles(roleIds: number[], sql: Sql = this.sql): Promise<void> {
    const rows = await sql<
      { id: number; code: RoleCode }[]
    >`SELECT id, code FROM roles WHERE id IN ${sql(roleIds)}`;
    if (rows.length !== roleIds.length) throw new AppException(ErrorCode.ROLE_NOT_FOUND);
    if (rows.some((r) => r.code === RoleCode.ADMIN))
      throw new AppException(ErrorCode.ADMIN_ROLE_NOT_ASSIGNABLE);
  }

  private async emailTaken(email: string, exceptId?: string): Promise<boolean> {
    const [row] = await this.sql`
      SELECT 1 FROM users WHERE email = ${email} AND deleted_at IS NULL
      ${exceptId ? this.sql`AND id <> ${exceptId}` : this.sql``}`;
    return Boolean(row);
  }

  private identityFailure(error: unknown): never {
    if (error instanceof IdentityError) {
      if (error.code === 'EMAIL_TAKEN') {
        throw new AppException(ErrorCode.EMAIL_TAKEN, [
          { field: 'email', message: 'errors.EMAIL_TAKEN' },
        ]);
      }
      if (error.code === 'VALIDATION_ERROR') {
        throw new AppException(ErrorCode.VALIDATION_ERROR, [
          { field: 'password', message: 'validation.password.pattern' },
        ]);
      }
    }
    this.logger.error({ err: error }, 'Identity provider call failed');
    throw new AppException(ErrorCode.IDENTITY_PROVIDER_ERROR);
  }

  async create(dto: CreateUserDto, actor: Actor, ip?: string): Promise<UserView> {
    await this.checkRoles(dto.roleIds);
    if (await this.emailTaken(dto.email)) {
      throw new AppException(ErrorCode.EMAIL_TAKEN, [
        { field: 'email', message: 'errors.EMAIL_TAKEN' },
      ]);
    }

    let keycloakId: string;
    try {
      keycloakId = await this.identity.createUser(
        { email: dto.email, firstName: dto.firstName, lastName: dto.lastName, enabled: true },
        dto.password,
      );
    } catch (error) {
      this.identityFailure(error);
    }

    try {
      const id = await this.sql.begin(async (tx) => {
        const [row] = await tx<{ id: string }[]>`
          INSERT INTO users (keycloak_id, first_name, last_name, email)
          VALUES (${keycloakId}, ${dto.firstName}, ${dto.lastName}, ${dto.email})
          RETURNING id`;
        const userId = row!.id;
        await tx`
          INSERT INTO user_roles ${tx(dto.roleIds.map((roleId) => ({ user_id: userId, role_id: roleId, assigned_by: actor.id })))}`;
        await this.audit.record(
          {
            actorId: actor.id,
            action: 'user.create',
            entity: 'user',
            entityId: userId,
            payload: { roleIds: dto.roleIds },
            ip,
          },
          tx,
        );
        return userId;
      });
      return this.get(id);
    } catch (error) {
      await this.identity
        .deleteUser(keycloakId)
        .catch((cleanup: unknown) =>
          this.logger.error({ err: cleanup, keycloakId }, 'Could not roll back Keycloak user'),
        );
      throw error;
    }
  }

  async update(id: string, dto: UpdateUserDto, actor: Actor, ip?: string): Promise<UserView> {
    const current = await this.findRow(id);
    const currentRoleIds = current.roles.map((r) => r.id).sort();
    const nextRoleIds = dto.roleIds ? [...dto.roleIds].sort() : currentRoleIds;
    const rolesChanged = nextRoleIds.join() !== currentRoleIds.join();

    if (rolesChanged) {
      if (current.id === actor.id || current.isSystem)
        throw new AppException(ErrorCode.CANNOT_MODIFY_SELF);
      await this.checkRoles(nextRoleIds);
    }
    if (dto.email && dto.email !== current.email && (await this.emailTaken(dto.email, id))) {
      throw new AppException(ErrorCode.EMAIL_TAKEN, [
        { field: 'email', message: 'errors.EMAIL_TAKEN' },
      ]);
    }

    const profile = {
      ...(dto.firstName && dto.firstName !== current.firstName ? { firstName: dto.firstName } : {}),
      ...(dto.lastName && dto.lastName !== current.lastName ? { lastName: dto.lastName } : {}),
      ...(dto.email && dto.email !== current.email ? { email: dto.email } : {}),
    };

    try {
      if (Object.keys(profile).length) await this.identity.updateUser(current.keycloakId, profile);
      if (dto.password) await this.identity.resetPassword(current.keycloakId, dto.password);
    } catch (error) {
      this.identityFailure(error);
    }

    await this.sql.begin(async (tx) => {
      if (Object.keys(profile).length) {
        await tx`
          UPDATE users SET
            first_name = ${profile.firstName ?? current.firstName},
            last_name = ${profile.lastName ?? current.lastName},
            email = ${profile.email ?? current.email}
          WHERE id = ${id}`;
      }
      if (rolesChanged) {
        await tx`DELETE FROM user_roles WHERE user_id = ${id}`;
        await tx`
          INSERT INTO user_roles ${tx(nextRoleIds.map((roleId) => ({ user_id: id, role_id: roleId, assigned_by: actor.id })))}`;
        await this.audit.record(
          {
            actorId: actor.id,
            action: 'user.roles',
            entity: 'user',
            entityId: id,
            payload: { before: current.roles.map((r) => r.code), after: nextRoleIds },
            ip,
          },
          tx,
        );
      }
      if (Object.keys(profile).length || dto.password) {
        await this.audit.record(
          {
            actorId: actor.id,
            action: 'user.update',
            entity: 'user',
            entityId: id,
            payload: { fields: [...Object.keys(profile), ...(dto.password ? ['password'] : [])] },
            ip,
          },
          tx,
        );
      }
    });
    if (dto.password && id !== actor.id) await this.sessions.deleteAllForUser(id);
    return this.get(id);
  }

  async setStatus(id: string, isActive: boolean, actor: Actor, ip?: string): Promise<UserView> {
    const current = await this.findRow(id);
    if (current.id === actor.id || current.isSystem)
      throw new AppException(ErrorCode.CANNOT_MODIFY_SELF);
    if (current.isActive === isActive) return this.toView(current);

    try {
      await this.identity.updateUser(current.keycloakId, { enabled: isActive });
      if (!isActive) await this.identity.logoutUser(current.keycloakId);
    } catch (error) {
      this.identityFailure(error);
    }

    await this.sql.begin(async (tx) => {
      await tx`UPDATE users SET is_active = ${isActive} WHERE id = ${id}`;
      if (!isActive) await this.sessions.deleteAllForUser(id, tx);
      await this.audit.record(
        {
          actorId: actor.id,
          action: isActive ? 'user.activate' : 'user.block',
          entity: 'user',
          entityId: id,
          ip,
        },
        tx,
      );
    });
    return this.get(id);
  }

  async remove(id: string, actor: Actor, ip?: string): Promise<void> {
    const current = await this.findRow(id);
    if (current.id === actor.id || current.isSystem)
      throw new AppException(ErrorCode.CANNOT_MODIFY_SELF);

    await this.sql.begin(async (tx) => {
      await tx`UPDATE users SET deleted_at = now(), is_active = FALSE WHERE id = ${id}`;
      await this.sessions.deleteAllForUser(id, tx);
      await this.audit.record(
        {
          actorId: actor.id,
          action: 'user.delete',
          entity: 'user',
          entityId: id,
          payload: { email: current.email },
          ip,
        },
        tx,
      );
    });

    try {
      await this.identity.deleteUser(current.keycloakId);
    } catch (error) {
      this.logger.error(
        { err: error, keycloakId: current.keycloakId },
        'Keycloak user not deleted',
      );
    }
  }
}
