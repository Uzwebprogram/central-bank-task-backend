import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Sql } from './create-sql';

const MIGRATIONS_DIR = join(__dirname, 'migrations');
const DOWN_MARKER = /^--\s*migrate:down\s*$/m;

interface MigrationFile {
  name: string;
  up: string;
  down: string;
}

async function loadMigrations(): Promise<MigrationFile[]> {
  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();
  return Promise.all(
    files.map(async (name) => {
      const content = await readFile(join(MIGRATIONS_DIR, name), 'utf8');
      const [up = '', down = ''] = content.split(DOWN_MARKER);
      return { name, up: up.trim(), down: down.trim() };
    }),
  );
}

async function ensureTable(sql: Sql): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name       TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
}

export async function migrate(
  sql: Sql,
  log: (msg: string) => void = console.log,
): Promise<string[]> {
  await ensureTable(sql);
  return sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(872364)`;
    const applied = new Set(
      (await tx<{ name: string }[]>`SELECT name FROM schema_migrations`).map((r) => r.name),
    );
    const done: string[] = [];
    for (const migration of await loadMigrations()) {
      if (applied.has(migration.name)) continue;
      await tx.unsafe(migration.up);
      await tx`INSERT INTO schema_migrations (name) VALUES (${migration.name})`;
      log(`applied ${migration.name}`);
      done.push(migration.name);
    }
    if (done.length === 0) log('database is up to date');
    return done;
  });
}

export async function rollback(sql: Sql, log: (msg: string) => void = console.log): Promise<void> {
  await ensureTable(sql);
  const [last] = await sql<{ name: string }[]>`
    SELECT name FROM schema_migrations ORDER BY name DESC LIMIT 1`;
  if (!last) {
    log('nothing to roll back');
    return;
  }
  const migration = (await loadMigrations()).find((m) => m.name === last.name);
  if (!migration?.down) throw new Error(`${last.name} has no "-- migrate:down" section`);
  await sql.begin(async (tx) => {
    await tx.unsafe(migration.down);
    await tx`DELETE FROM schema_migrations WHERE name = ${last.name}`;
  });
  log(`rolled back ${last.name}`);
}
