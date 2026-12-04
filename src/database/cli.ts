import 'dotenv/config';
import { createSql } from './create-sql';
import { migrate, rollback } from './migrator';
import { seed } from './seeds/seed';

async function main(): Promise<void> {
  const command = process.argv[2];
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is required');
  const sql = createSql(url, { max: 1 });
  try {
    if (command === 'migrate') await migrate(sql);
    else if (command === 'rollback') await rollback(sql);
    else if (command === 'seed') await seed(sql);
    else throw new Error(`Unknown command "${command}". Use migrate | rollback | seed.`);
  } finally {
    await sql.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
