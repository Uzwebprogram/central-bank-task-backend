import postgres from 'postgres';

export type Sql = postgres.Sql;
export type Queryable = postgres.Sql | postgres.TransactionSql;

export function createSql(url: string, options: postgres.Options<Record<string, never>> = {}): Sql {
  return postgres(url, {
    max: 10,
    idle_timeout: 30,
    connect_timeout: 10,
    transform: postgres.camel,
    onnotice: () => undefined,
    ...options,
  });
}
