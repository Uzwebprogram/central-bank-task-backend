import { createHash } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { createValidationPipe } from '../src/common/pipes/validation.pipe';
import { createSql, type Sql } from '../src/database/create-sql';
import { migrate, rollback } from '../src/database/migrator';
import { seed } from '../src/database/seeds/seed';
import {
  OIDC_CLIENT,
  OidcError,
  type LoginChecks,
  type OidcClient,
  type TokenSet,
} from '../src/modules/auth/oidc.client';
import { IDENTITY_ADMIN, type IdentityAdmin } from '../src/modules/identity/identity.module';
import { IdentityError } from '../src/modules/identity/keycloak-admin.client';

export const ORIGIN = 'http://urm.test';

export function kcId(email: string): string {
  const hex = createHash('sha256').update(email).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export class FakeOidc implements OidcClient {
  identity: FakeIdentity | null = null;
  liveRefresh = new Set<string>();
  accessTtl = 300;
  refreshCalls = 0;
  revoked: string[] = [];
  private counter = 0;

  private issue(sub: string): TokenSet {
    const refreshToken = `rt-${sub}-${++this.counter}`;
    this.liveRefresh.add(refreshToken);
    return {
      accessToken: `at-${this.counter}`,
      refreshToken,
      idToken: `id-${this.counter}`,
      expiresIn: this.accessTtl,
      sub,
      sid: `kc-session-${sub}`,
    };
  }

  async authorizationUrl(p: { state: string }): Promise<string> {
    return `http://idp.test/authorize?state=${p.state}`;
  }

  async exchangeCode(url: URL, checks: LoginChecks): Promise<TokenSet> {
    if (url.searchParams.get('state') !== checks.state) throw new OidcError('state mismatch');
    const code = url.searchParams.get('code');
    if (!code) throw new OidcError('no code');
    return this.issue(code);
  }

  async passwordGrant(email: string, password: string): Promise<TokenSet> {
    const entry = [...(this.identity?.users.entries() ?? [])].find(([, u]) => u.email === email);
    if (!entry || entry[1].password !== password) throw new OidcError('invalid', false, 'invalid');
    if (!entry[1].enabled) throw new OidcError('disabled', false, 'disabled');
    return this.issue(entry[0]);
  }

  async refresh(token: string): Promise<TokenSet> {
    this.refreshCalls += 1;
    if (!this.liveRefresh.delete(token)) throw new OidcError('invalid_grant', true);
    return this.issue(token.split('-').slice(1, -1).join('-'));
  }

  async revoke(token: string): Promise<void> {
    this.revoked.push(token);
    this.liveRefresh.delete(token);
  }

  async endSessionUrl(): Promise<string> {
    return 'http://idp.test/logout';
  }

  async verifyLogoutToken(token: string) {
    if (!token.startsWith('valid:')) throw new OidcError('bad token');
    return { sid: token.slice('valid:'.length) };
  }
}

export class FakeIdentity implements IdentityAdmin {
  users = new Map<string, { email: string; enabled: boolean; password?: string }>();
  failNext: IdentityError | null = null;
  private created = new Map<string, number>();

  private check() {
    const error = this.failNext;
    this.failNext = null;
    if (error) throw error;
  }

  async findByEmail(email: string) {
    return [...this.users.entries()].find(([, u]) => u.email === email)?.[0] ?? null;
  }

  async createUser(input: { email: string; enabled: boolean }, password: string) {
    this.check();
    if (await this.findByEmail(input.email)) throw new IdentityError('EMAIL_TAKEN', 'exists');
    const n = this.created.get(input.email) ?? 0;
    this.created.set(input.email, n + 1);
    const id = kcId(n ? `${input.email}#${n}` : input.email);
    this.users.set(id, { email: input.email, enabled: input.enabled, password });
    return id;
  }

  async updateUser(id: string, input: { email?: string; enabled?: boolean }) {
    this.check();
    const user = this.users.get(id);
    if (user)
      Object.assign(
        user,
        input.email ? { email: input.email } : {},
        input.enabled !== undefined ? { enabled: input.enabled } : {},
      );
  }

  async resetPassword(id: string, password: string) {
    this.check();
    const user = this.users.get(id);
    if (user) user.password = password;
  }

  async logoutUser() {
    this.check();
  }

  async deleteUser(id: string) {
    this.users.delete(id);
  }
}

export interface TestContext {
  app: INestApplication;
  sql: Sql;
  oidc: FakeOidc;
  identity: FakeIdentity;
}

export async function createTestApp(): Promise<TestContext> {
  const sql = createSql(process.env.DATABASE_URL as string, { max: 2 });
  await sql`SELECT pg_advisory_lock(4242)`;
  for (let i = 0; i < 20; i++) await rollback(sql, () => undefined);
  await sql`DROP TABLE IF EXISTS schema_migrations`;
  await migrate(sql, () => undefined);
  const identity = new FakeIdentity();
  await seed(
    sql,
    (input, password) => identity.createUser(input, password),
    () => undefined,
  );

  const oidc = new FakeOidc();
  oidc.identity = identity;
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(OIDC_CLIENT)
    .useValue(oidc)
    .overrideProvider(IDENTITY_ADMIN)
    .useValue(identity)
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  app.use(cookieParser());
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(createValidationPipe());
  await app.init();
  return { app, sql, oidc, identity };
}

export async function closeTestApp(ctx: TestContext): Promise<void> {
  await ctx.app.close();
  await ctx.sql`SELECT pg_advisory_unlock(4242)`;
  await ctx.sql.end();
}

export interface Agent {
  cookie: string;
  csrf: string;
  get: (url: string) => request.Test;
  send: (method: 'post' | 'patch' | 'delete', url: string, body?: object) => request.Test;
}

export async function login(ctx: TestContext, email: string): Promise<Agent> {
  const server = ctx.app.getHttpServer();
  const start = await request(server).get('/api/v1/auth/sso?returnTo=/users').expect(303);
  const state = new URL(start.headers.location as string).searchParams.get('state');
  const loginCookie = (start.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
  const callback = await request(server)
    .get(`/api/v1/auth/callback?code=${kcId(email)}&state=${state}`)
    .set('Cookie', loginCookie)
    .expect(303);
  const setCookie = (callback.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
  const sid = setCookie.find((c) => c.startsWith('urm_sid='));
  if (!sid) throw new Error(`login failed for ${email}: ${callback.headers.location}`);
  const cookie = sid.split(';')[0]!;
  const session = await request(server)
    .get('/api/v1/auth/session')
    .set('Cookie', cookie)
    .expect(200);
  const csrf = (session.body as { data: { csrfToken: string } }).data.csrfToken;
  return {
    cookie,
    csrf,
    get: (url) => request(server).get(`/api/v1${url}`).set('Cookie', cookie),
    send: (method, url, body) => {
      const agent = request(server);
      const req = agent[method](`/api/v1${url}`)
        .set('Cookie', cookie)
        .set('Origin', ORIGIN)
        .set('X-CSRF-Token', csrf);
      return body ? req.send(body) : req;
    },
  };
}
