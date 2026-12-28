import 'dotenv/config';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import pg from 'pg';
import { resolveDatabaseUrl } from './lib/supabaseDb.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));

async function main() {
  const databaseUrl = resolveDatabaseUrl();
  if (!databaseUrl) {
    throw new Error('Falta DATABASE_URL (o SUPABASE_DB_PASSWORD) en .env');
  }

  const sql = readFileSync(join(__dirname, '..', 'supabase', 'session-block-comments.sql'), 'utf8');
  const client = new pg.Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });

  await client.connect();
  await client.query(sql);
  await client.end();

  console.log('✓ Tabla session_log_block_comments y bucket session-block-audio aplicados');
}

main().catch((error) => {
  console.error('Error:', error.message ?? error);
  process.exit(1);
});
