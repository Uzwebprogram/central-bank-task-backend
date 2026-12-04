import { Inject, Injectable, Logger } from '@nestjs/common';
import { AppException } from '../../common/errors/app.exception';
import { randomToken, sha256, TokenCipher } from '../../common/crypto/token-cipher';
import { AppConfig } from '../../config/app-config.service';
import type { Queryable, Sql } from '../../database/create-sql';
import { SQL } from '../../database/database.constants';
import { ErrorCode, isRoleCode } from '../../shared';
import { OIDC_CLIENT, OidcError, type OidcClient, type TokenSet } from './oidc.client';

export const TOKEN_CIPHER = Symbol('TOKEN_CIPHER');

const REFRESH_SKEW_MS = 30_000;
const TOUCH_INTERVAL_MS = 60_000;

export interface SessionContext {
  idHash: Buffer;
  user: Express.AuthenticatedUser;
  csrfToken: string;
  accessExpiresAt: Date;
  expiresAt: Date;
  lastSeenAt: Date;
  previousLoginAt: Date | null;
}

export interface ActiveSessionView {
  id: string;
  userAgent: string | null;
  ip: string | null;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
}

interface SessionRow {
  idHash: Buffer;
  csrfToken: string;
  accessExpiresAt: Date;
  expiresAt: Date;
  lastSeenAt: Date;
  previousLoginAt: Date | null;
  userId: string;
  keycloakId: string;
  email: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
  roles: string[];
}

@Injectable()
export class SessionsService {
  private readonly logger = new Logger(SessionsService.name);

  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(OIDC_CLIENT) private readonly oidc: OidcClient,
    @Inject(TOKEN_CIPHER) private readonly cipher: TokenCipher,
    private readonly config: AppConfig,
  ) {}

  private get idleMs(): number {
    return this.config.get('SESSION_IDLE_MINUTES') * 60_000;
  }

  private encryptTokens(idHash: Buffer, tokens: TokenSet) {
    const aad = idHash.toString('hex');
    return {
      access: this.cipher.encrypt(tokens.accessToken, aad),
      refresh: this.cipher.encrypt(tokens.refreshToken, aad),
      id: tokens.idToken ? this.cipher.encrypt(tokens.idToken, aad) : null,
      accessExpiresAt: new Date(Date.now() + tokens.expiresIn * 1000),
    };
  }

  async create(input: {
    userId: string;
    tokens: TokenSet;
    ip: string | null;
    userAgent: string | null;
    previousLoginAt: Date | null;
  }): Promise<{ sid: string; csrfToken: string; expiresAt: Date }> {
    const sid = randomToken(32);
    const csrfToken = randomToken(32);
    const idHash = sha256(sid);
    const enc = this.encryptTokens(idHash, input.tokens);
    const expiresAt = new Date(Date.now() + this.config.get('SESSION_MAX_HOURS') * 3_600_000);
    await this.sql`
      INSERT INTO sessions (id_hash, user_id, kc_session_id, access_token_enc, refresh_token_enc, id_token_enc,
                            access_expires_at, csrf_token, ip, user_agent, expires_at, previous_login_at)
      VALUES (${idHash}, ${input.userId}, ${input.tokens.sid ?? null}, ${enc.access}, ${enc.refresh}, ${enc.id},
              ${enc.accessExpiresAt}, ${csrfToken}, ${input.ip}, ${input.userAgent?.slice(0, 512) ?? null},
              ${expiresAt}, ${input.previousLoginAt})`;
    return { sid, csrfToken, expiresAt };
  }

  async find(sid: string): Promise<SessionContext | null> {
    if (!sid || sid.length > 128) return null;
    const idHash = sha256(sid);
    const [row] = await this.sql<SessionRow[]>`
      SELECT s.id_hash, s.csrf_token, s.access_expires_at, s.expires_at, s.last_seen_at, s.previous_login_at,
             u.id AS user_id, u.keycloak_id::text, u.email::text, u.first_name, u.last_name, u.is_active,
             COALESCE(array_agg(r.code ORDER BY r.id) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles
      FROM sessions s
      JOIN users u ON u.id = s.user_id AND u.deleted_at IS NULL
      LEFT JOIN user_roles ur ON ur.user_id = u.id
      LEFT JOIN roles r ON r.id = ur.role_id
      WHERE s.id_hash = ${idHash}
      GROUP BY s.id_hash, u.id`;
    if (!row) return null;

    const now = Date.now();
    if (
      row.expiresAt.getTime() <= now ||
      row.lastSeenAt.getTime() + this.idleMs <= now ||
      !row.isActive
    ) {
      await this.delete(idHash);
      return null;
    }

    return {
      idHash,
      csrfToken: row.csrfToken,
      accessExpiresAt: row.accessExpiresAt,
      expiresAt: row.expiresAt,
      lastSeenAt: row.lastSeenAt,
      previousLoginAt: row.previousLoginAt,
      user: {
        id: row.userId,
        keycloakId: row.keycloakId,
        email: row.email,
        firstName: row.firstName,
        lastName: row.lastName,
        roles: row.roles.filter(isRoleCode),
      },
    };
  }

  async refreshIfNeeded(session: SessionContext): Promise<void> {
    if (session.accessExpiresAt.getTime() - REFRESH_SKEW_MS > Date.now()) return;

    const outcome = await this.sql
      .begin(async (tx) => {
        const [row] = await tx<{ refreshTokenEnc: string; accessExpiresAt: Date }[]>`
        SELECT refresh_token_enc, access_expires_at FROM sessions
        WHERE id_hash = ${session.idHash}
        FOR UPDATE`;
        if (!row) return 'gone' as const;
        if (row.accessExpiresAt.getTime() - REFRESH_SKEW_MS > Date.now()) return 'fresh' as const;

        const aad = session.idHash.toString('hex');
        let tokens: TokenSet;
        try {
          tokens = await this.oidc.refresh(this.cipher.decrypt(row.refreshTokenEnc, aad));
        } catch (error) {
          if (error instanceof OidcError && error.invalidGrant) {
            await tx`DELETE FROM sessions WHERE id_hash = ${session.idHash}`;
            return 'revoked' as const;
          }
          throw error;
        }
        const enc = this.encryptTokens(session.idHash, tokens);
        await tx`
        UPDATE sessions
        SET access_token_enc = ${enc.access}, refresh_token_enc = ${enc.refresh},
            id_token_enc = COALESCE(${enc.id}, id_token_enc), access_expires_at = ${enc.accessExpiresAt}
        WHERE id_hash = ${session.idHash}`;
        session.accessExpiresAt = enc.accessExpiresAt;
        return 'refreshed' as const;
      })
      .catch((error: unknown) => {
        this.logger.error({ err: error }, 'Session refresh failed');
        throw new AppException(ErrorCode.IDENTITY_PROVIDER_ERROR);
      });

    if (outcome === 'gone' || outcome === 'revoked')
      throw new AppException(ErrorCode.SESSION_EXPIRED);
  }

  async touch(session: SessionContext): Promise<void> {
    if (Date.now() - session.lastSeenAt.getTime() < TOUCH_INTERVAL_MS) return;
    await this.sql`UPDATE sessions SET last_seen_at = now() WHERE id_hash = ${session.idHash}`;
  }

  async destroy(idHash: Buffer): Promise<{ refreshToken: string | null; idToken: string | null }> {
    const [row] = await this.sql<{ refreshTokenEnc: string; idTokenEnc: string | null }[]>`
      DELETE FROM sessions WHERE id_hash = ${idHash}
      RETURNING refresh_token_enc, id_token_enc`;
    if (!row) return { refreshToken: null, idToken: null };
    const aad = idHash.toString('hex');
    const open = (value: string | null) => {
      try {
        return value ? this.cipher.decrypt(value, aad) : null;
      } catch {
        return null;
      }
    };
    return { refreshToken: open(row.refreshTokenEnc), idToken: open(row.idTokenEnc) };
  }

  async delete(idHash: Buffer): Promise<void> {
    await this.sql`DELETE FROM sessions WHERE id_hash = ${idHash}`;
  }

  async deleteAllForUser(userId: string, tx: Queryable = this.sql): Promise<number> {
    const result = await tx`DELETE FROM sessions WHERE user_id = ${userId}`;
    return result.count;
  }

  async deleteOthers(userId: string, keep: Buffer): Promise<number> {
    const result = await this
      .sql`DELETE FROM sessions WHERE user_id = ${userId} AND id_hash <> ${keep}`;
    return result.count;
  }

  async deleteByIdentity(claims: { sid?: string; sub?: string }): Promise<number> {
    if (claims.sid) {
      const result = await this.sql`DELETE FROM sessions WHERE kc_session_id = ${claims.sid}`;
      return result.count;
    }
    if (claims.sub) {
      const result = await this.sql`
        DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE keycloak_id = ${claims.sub})`;
      return result.count;
    }
    return 0;
  }

  async listForUser(userId: string, current: Buffer): Promise<ActiveSessionView[]> {
    const rows = await this.sql<
      {
        idHash: Buffer;
        userAgent: string | null;
        ip: string | null;
        createdAt: Date;
        lastSeenAt: Date;
      }[]
    >`
      SELECT id_hash, user_agent, host(ip) AS ip, created_at, last_seen_at
      FROM sessions
      WHERE user_id = ${userId} AND expires_at > now()
      ORDER BY last_seen_at DESC`;
    return rows
      .map((r) => ({
        id: sha256(r.idHash.toString('hex')).toString('hex').slice(0, 16),
        userAgent: r.userAgent,
        ip: r.ip,
        createdAt: r.createdAt.toISOString(),
        lastSeenAt: r.lastSeenAt.toISOString(),
        current: r.idHash.equals(current),
      }))
      .sort((a, b) => Number(b.current) - Number(a.current));
  }

  async purgeExpired(): Promise<number> {
    const result = await this.sql`
      DELETE FROM sessions
      WHERE expires_at <= now() OR last_seen_at <= now() - make_interval(mins => ${this.config.get('SESSION_IDLE_MINUTES')})`;
    return result.count;
  }
}
