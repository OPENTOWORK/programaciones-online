-- Fecha de registro del perfil, copiada del alta en auth.users.

alter table public."Perfil"
  add column if not exists created_at timestamptz;

update public."Perfil" as profile
set created_at = users.created_at
from auth.users as users
where profile.id = users.id
  and profile.created_at is distinct from users.created_at;

alter table public."Perfil"
  alter column created_at set default now();

create or replace function public.keep_perfil_created_at()
returns trigger
language plpgsql
as $$
begin
  if old.created_at is not null then
    new.created_at = old.created_at;
  end if;
  return new;
end;
$$;

drop trigger if exists perfil_keep_created_at on public."Perfil";
create trigger perfil_keep_created_at
  before update on public."Perfil"
  for each row
  execute function public.keep_perfil_created_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  atleta_role_id uuid;
  athlete_name text;
begin
  select id
  into atleta_role_id
  from public.roles
  where slug = 'atleta'
  limit 1;

  athlete_name := coalesce(new.raw_user_meta_data->>'name', 'Usuario');

  insert into public."Perfil" (id, name, email, id_roles, created_at)
  values (
    new.id,
    athlete_name,
    new.email,
    atleta_role_id,
    coalesce(new.created_at, now())
  )
  on conflict (id) do update
  set
    name = excluded.name,
    email = excluded.email,
    id_roles = coalesce(public."Perfil".id_roles, excluded.id_roles),
    created_at = coalesce(public."Perfil".created_at, excluded.created_at);

  -- El mensaje de bienvenida nunca debe impedir que se complete un registro.
  begin
    perform public.send_signup_welcome_message(new.id, athlete_name);
  exception
    when others then
      raise warning 'send_signup_welcome_message failed for %: %', new.id, sqlerrm;
  end;

  return new;
end;
$$;
