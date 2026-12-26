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

  const sql = readFileSync(join(__dirname, '..', 'supabase', 'assign-athlete-staff.sql'), 'utf8');
  const client = new pg.Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });

  await client.connect();
  const constraint = await client.query(
    `select 1
     from pg_constraint
     where conname = 'trainer_crm_leads_athlete_id_key'
       and conrelid = 'public.trainer_crm_leads'::regclass`,
  );
  if (constraint.rowCount === 0) {
    throw new Error('Falta la restricción única de trainer_crm_leads.athlete_id');
  }

  await client.query(sql);
  await client.end();
  console.log('✓ Función assign_athlete_staff aplicada');
}

main().catch((error) => {
  console.error('Error:', error.message ?? error);
  process.exit(1);
});
