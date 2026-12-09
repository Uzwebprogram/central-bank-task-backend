import { checkPassword, RoleCode } from '../../shared';
import {
  KeycloakAdminClient,
  type IdentityInput,
} from '../../modules/identity/keycloak-admin.client';
import type { Sql } from '../create-sql';
import {
  buildPaymentHistory,
  buildPayments,
  buildReports,
  DEMO_USERS,
  ROLES,
  type DemoUser,
} from './demo-data';

export type EnsureIdentity = (input: IdentityInput, password: string) => Promise<string>;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required for seeding`);
  return value;
}

function keycloakIdentity(): EnsureIdentity {
  const admin = new KeycloakAdminClient({
    baseUrl: requireEnv('KEYCLOAK_INTERNAL_URL'),
    realm: process.env.KEYCLOAK_REALM ?? 'urm',
    clientId: process.env.KEYCLOAK_ADMIN_CLIENT_ID ?? 'urm-admin',
    clientSecret: requireEnv('KEYCLOAK_ADMIN_CLIENT_SECRET'),
  });
  return async (input, password) => {
    const existing = await admin.findByEmail(input.email);
    if (existing) return existing;
    return admin.createUser(input, password);
  };
}

async function seedRoles(sql: Sql): Promise<Map<RoleCode, number>> {
  for (const role of ROLES) {
    await sql`
      INSERT INTO roles (code, name, description, is_system)
      VALUES (${role.code}, ${role.name}, ${role.description}, ${role.isSystem})
      ON CONFLICT (code) DO UPDATE
        SET name = EXCLUDED.name, description = EXCLUDED.description, is_system = EXCLUDED.is_system`;
  }
  const rows = await sql<{ id: number; code: RoleCode }[]>`SELECT id, code FROM roles`;
  return new Map(rows.map((r) => [r.code, r.id]));
}

async function seedUser(
  sql: Sql,
  ensureIdentity: EnsureIdentity,
  roleIds: Map<RoleCode, number>,
  user: DemoUser & { isSystem?: boolean },
  password: string,
): Promise<void> {
  const keycloakId = await ensureIdentity(
    { email: user.email, firstName: user.firstName, lastName: user.lastName, enabled: user.active },
    password,
  );
  await sql.begin(async (tx) => {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO users (keycloak_id, first_name, last_name, email, is_active, is_system)
      VALUES (${keycloakId}, ${user.firstName}, ${user.lastName}, ${user.email}, ${user.active}, ${user.isSystem ?? false})
      ON CONFLICT (keycloak_id) DO UPDATE SET email = EXCLUDED.email
      RETURNING id`;
    if (!row) throw new Error(`Could not upsert ${user.email}`);
    for (const code of user.roles) {
      await tx`
        INSERT INTO user_roles (user_id, role_id)
        VALUES (${row.id}, ${roleIds.get(code) ?? null})
        ON CONFLICT DO NOTHING`;
    }
  });
}

async function seedPayments(sql: Sql): Promise<number> {
  const [{ count } = { count: 0 }] = await sql<
    { count: number }[]
  >`SELECT count(*)::int AS count FROM payments`;
  if (count > 0) return 0;
  const rows = buildPayments().map((p) => ({
    reference: p.reference,
    payer_name: p.payerName,
    amount: p.amount,
    method: p.method,
    status: p.status,
    created_at: p.createdAt,
  }));
  await sql`INSERT INTO payments ${sql(rows)}`;
  return rows.length;
}

async function seedPaymentHistory(sql: Sql): Promise<number> {
  const [state] = await sql<{ earliest: Date | null; history: number }[]>`
    SELECT min(created_at) AS earliest,
           count(*) FILTER (WHERE reference LIKE 'PAY-H-%')::int AS history
    FROM payments`;
  if (!state?.earliest || state.history > 0) return 0;
  const rows = buildPaymentHistory(state.earliest).map((p) => ({
    reference: p.reference,
    payer_name: p.payerName,
    amount: p.amount,
    method: p.method,
    status: p.status,
    created_at: p.createdAt,
  }));
  for (let i = 0; i < rows.length; i += 500) {
    await sql`INSERT INTO payments ${sql(rows.slice(i, i + 500))}`;
  }
  return rows.length;
}

async function seedReports(sql: Sql): Promise<number> {
  const [{ count } = { count: 0 }] = await sql<
    { count: number }[]
  >`SELECT count(*)::int AS count FROM reports`;
  if (count > 0) return 0;
  const rows = buildReports().map((r) => ({
    title: r.title,
    type: r.type,
    period_from: r.periodFrom,
    period_to: r.periodTo,
    total: r.total,
    unit: r.unit,
    created_at: r.createdAt,
  }));
  await sql`INSERT INTO reports ${sql(rows)}`;
  return rows.length;
}

export async function seed(
  sql: Sql,
  ensureIdentity: EnsureIdentity = keycloakIdentity(),
  log: (msg: string) => void = console.log,
): Promise<void> {
  const adminPassword = requireEnv('ADMIN_PASSWORD');
  const demoPassword = process.env.DEMO_PASSWORD ?? adminPassword;
  for (const [name, value] of [
    ['ADMIN_PASSWORD', adminPassword],
    ['DEMO_PASSWORD', demoPassword],
  ]) {
    if (checkPassword(value ?? '').length)
      throw new Error(`${name} does not satisfy the password policy`);
  }

  const roleIds = await seedRoles(sql);
  log(`roles: ${roleIds.size}`);

  await seedUser(
    sql,
    ensureIdentity,
    roleIds,
    {
      firstName: process.env.ADMIN_FIRST_NAME ?? 'Sherzod',
      lastName: process.env.ADMIN_LAST_NAME ?? 'Rahimov',
      email: requireEnv('ADMIN_EMAIL').toLowerCase(),
      roles: [RoleCode.ADMIN],
      active: true,
      isSystem: true,
    },
    adminPassword,
  );
  log('admin user ready');

  if (process.env.SEED_DEMO_USERS !== 'false') {
    for (const user of DEMO_USERS) await seedUser(sql, ensureIdentity, roleIds, user, demoPassword);
    log(`demo users: ${DEMO_USERS.length}`);
  }

  log(`payments inserted: ${await seedPayments(sql)}`);
  log(`older payments inserted: ${await seedPaymentHistory(sql)}`);
  log(`reports inserted: ${await seedReports(sql)}`);
}
