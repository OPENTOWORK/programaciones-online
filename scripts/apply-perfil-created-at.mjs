import 'dotenv/config';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import pg from 'pg';
import { resolveDatabaseUrl } from './lib/annualWorkoutImport.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim() || resolveDatabaseUrl('nsdurlikkuoxqobabixr');
  if (!databaseUrl) {
    throw new Error('Falta DATABASE_URL en .env');
  }

  const sql = readFileSync(join(__dirname, '..', 'supabase', 'perfil-created-at.sql'), 'utf8');
  const client = new pg.Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });

  await client.connect();
  await client.query(sql);

  const { rows } = await client.query(
    `select count(*)::int as total, count(created_at)::int as with_date
     from public."Perfil"`,
  );
  await client.end();

  console.log(`✓ Perfil.created_at aplicado (${rows[0].with_date}/${rows[0].total} con fecha)`);
}

main().catch((error) => {
  console.error('Error:', error.message ?? error);
  process.exit(1);
});
