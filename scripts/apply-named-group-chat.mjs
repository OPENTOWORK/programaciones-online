import 'dotenv/config';
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_REF = 'nsdurlikkuoxqobabixr';

const GROUP_NAME = 'progras Cross';
const MEMBER_EMAILS = [
  '11alfonsocv1c@gmail.com',
  'srgbasanta@gmail.com',
  'anuardelfinista3@gmail.com',
  'c.requebet@gmail.com',
  'eric.crusi@gmail.com',
  'celialeno17@gmail.com',
  'raulboliyo@gmail.com',
  'c.leiro94@gmail.com',
  'nellyarita1595@gmail.com',
  'direccion@opentowork.com',
];

function resolveDatabaseUrl() {
  if (process.env.DATABASE_URL?.trim()) {
    return process.env.DATABASE_URL.trim();
  }

  const password = process.env.SUPABASE_DB_PASSWORD?.trim();
  if (!password) return null;

  const host = process.env.SUPABASE_DB_HOST?.trim() || `db.${PROJECT_REF}.supabase.co`;
  const user = process.env.SUPABASE_DB_USER?.trim() || 'postgres';
  const database = process.env.SUPABASE_DB_NAME?.trim() || 'postgres';
  const port = process.env.SUPABASE_DB_PORT?.trim() || '5432';

  return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${database}`;
}

async function seedPrograsCross(client) {
  const users = await client.query(
    `
    select u.id, lower(u.email) as email, p.name
    from auth.users u
    left join public."Perfil" p on p.id = u.id
    where lower(u.email) = any($1)
    `,
    [MEMBER_EMAILS],
  );

  const missing = MEMBER_EMAILS.filter((email) => !users.rows.some((row) => row.email === email));
  if (missing.length > 0) {
    throw new Error(`No se encontraron estas cuentas: ${missing.join(', ')}`);
  }

  const existing = await client.query(`select id from public.chat_groups where name = $1 limit 1`, [
    GROUP_NAME,
  ]);

  let groupId = existing.rows[0]?.id;
  if (!groupId) {
    const inserted = await client.query(
      `insert into public.chat_groups (name) values ($1) returning id`,
      [GROUP_NAME],
    );
    groupId = inserted.rows[0].id;
  }

  for (const user of users.rows) {
    await client.query(
      `
      insert into public.chat_group_members (group_id, user_id)
      values ($1, $2)
      on conflict (group_id, user_id) do nothing
      `,
      [groupId, user.id],
    );
  }

  const members = await client.query(
    `
    select p.name, lower(u.email) as email
    from public.chat_group_members m
    join auth.users u on u.id = m.user_id
    left join public."Perfil" p on p.id = m.user_id
    where m.group_id = $1
    order by p.name
    `,
    [groupId],
  );

  return { groupId, members: members.rows };
}

async function main() {
  const databaseUrl = resolveDatabaseUrl();
  if (!databaseUrl) {
    throw new Error('Falta DATABASE_URL (o SUPABASE_DB_PASSWORD) en .env');
  }

  const sql = readFileSync(join(__dirname, '..', 'supabase', 'named-group-chat.sql'), 'utf8');
  const client = new pg.Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });

  await client.connect();
  await client.query(sql);
  const seeded = await seedPrograsCross(client);
  await client.end();

  console.log('✓ Chats de grupo aplicados en Supabase');
  console.log(`✓ Grupo "${GROUP_NAME}" (${seeded.groupId})`);
  for (const member of seeded.members) {
    console.log(`  - ${member.name ?? 'Usuario'} <${member.email}>`);
  }
}

main().catch((error) => {
  console.error('Error:', error.message ?? error);
  process.exit(1);
});
