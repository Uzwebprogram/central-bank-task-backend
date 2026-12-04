import { Inject, Injectable, Logger } from '@nestjs/common';
import { Paginated } from '../../common/dto/pagination.dto';
import type { Queryable, Sql } from '../../database/create-sql';
import { SQL } from '../../database/database.constants';

export type AuditAction =
  | 'user.create'
  | 'user.update'
  | 'user.roles'
  | 'user.block'
  | 'user.activate'
  | 'user.delete'
  | 'auth.login'
  | 'auth.logout'
  | 'auth.sessions_revoked';

export interface AuditRecord {
  actorId: string | null;
  action: AuditAction;
  entity: 'user' | 'session';
  entityId?: string | null;
  payload?: Record<string, unknown>;
  ip?: string | null;
}

export interface AuditEntry {
  id: string;
  action: AuditAction;
  actor: { id: string; name: string } | null;
  entity: string;
  entityId: string | null;
  target: string | null;
  payload: Record<string, unknown>;
  createdAt: string;
}

interface AuditRow {
  id: string;
  action: AuditAction;
  actorId: string | null;
  actorName: string | null;
  entity: string;
  entityId: string | null;
  targetName: string | null;
  payload: Record<string, unknown>;
  createdAt: Date;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(@Inject(SQL) private readonly sql: Sql) {}

  async record(entry: AuditRecord, tx: Queryable = this.sql): Promise<void> {
    await tx`
      INSERT INTO audit_logs (actor_id, action, entity, entity_id, payload, ip)
      VALUES (${entry.actorId}, ${entry.action}, ${entry.entity}, ${entry.entityId ?? null},
              ${tx.json((entry.payload ?? {}) as never)}, ${entry.ip ?? null})`;
  }

  async recordSafe(entry: AuditRecord): Promise<void> {
    try {
      await this.record(entry);
    } catch (error) {
      this.logger.error({ err: error, action: entry.action }, 'Audit write failed');
    }
  }

  async list(page: number, limit: number): Promise<Paginated<AuditEntry>> {
    const [{ total } = { total: 0 }] = await this.sql<{ total: number }[]>`
      SELECT count(*)::int AS total FROM audit_logs`;
    const rows = await this.sql<AuditRow[]>`
      SELECT a.id::text, a.action, a.actor_id, a.entity, a.entity_id, a.payload, a.created_at,
             CASE WHEN actor.id IS NULL THEN NULL ELSE actor.first_name || ' ' || actor.last_name END AS actor_name,
             CASE WHEN target.id IS NULL THEN NULL ELSE target.first_name || ' ' || target.last_name END AS target_name
      FROM audit_logs a
      LEFT JOIN users actor ON actor.id = a.actor_id
      LEFT JOIN users target ON a.entity = 'user' AND target.id::text = a.entity_id
      ORDER BY a.created_at DESC, a.id DESC
      LIMIT ${limit} OFFSET ${(page - 1) * limit}`;
    return Paginated.of(
      rows.map((r) => ({
        id: r.id,
        action: r.action,
        actor: r.actorId && r.actorName ? { id: r.actorId, name: r.actorName } : null,
        entity: r.entity,
        entityId: r.entityId,
        target: r.targetName,
        payload: r.payload,
        createdAt: r.createdAt.toISOString(),
      })),
      total,
      { page, limit },
    );
  }
}
