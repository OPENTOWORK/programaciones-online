-- Chats de grupo con miembros explícitos (atletas y staff).
-- El acceso depende de chat_group_members, no de la programación activa.

create table if not exists public.chat_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.chat_group_members (
  group_id uuid not null references public.chat_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  last_read_at timestamptz,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.chat_group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.chat_groups(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  sender text not null check (sender in ('user', 'trainer')),
  text text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists chat_group_members_user_idx
  on public.chat_group_members (user_id);

create index if not exists chat_group_messages_group_created_idx
  on public.chat_group_messages (group_id, created_at);

alter table public.chat_groups enable row level security;
alter table public.chat_group_members enable row level security;
alter table public.chat_group_messages enable row level security;

create or replace function public.is_chat_group_member(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.chat_group_members m
    where m.group_id = p_group_id
      and m.user_id = auth.uid()
  );
$$;

drop function if exists public.chat_group_profiles(uuid);
create function public.chat_group_profiles(p_group_id uuid)
returns table (id uuid, name text, email text, role_slug text)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    coalesce(nullif(trim(p.name), ''), 'Usuario') as name,
    coalesce(p.email, '') as email,
    r.slug as role_slug
  from public.chat_group_members m
  join public."Perfil" p on p.id = m.user_id
  left join public.roles r on r.id = p.id_roles
  where m.group_id = p_group_id
    and public.is_chat_group_member(p_group_id);
$$;

create or replace function public.can_manage_chat_group(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_administrador() and public.is_chat_group_member(p_group_id);
$$;

create or replace function public.search_chat_group_candidates(p_group_id uuid, p_query text)
returns table (id uuid, name text, email text, role_slug text)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    coalesce(nullif(trim(p.name), ''), 'Usuario') as name,
    coalesce(p.email, '') as email,
    r.slug as role_slug
  from public."Perfil" p
  left join public.roles r on r.id = p.id_roles
  where public.can_manage_chat_group(p_group_id)
    and not exists (
      select 1
      from public.chat_group_members m
      where m.group_id = p_group_id
        and m.user_id = p.id
    )
    and (
      length(trim(coalesce(p_query, ''))) = 0
      or lower(coalesce(p.name, '')) like '%' || lower(trim(p_query)) || '%'
      or lower(coalesce(p.email, '')) like '%' || lower(trim(p_query)) || '%'
    )
  order by p.name
  limit 30;
$$;

grant execute on function public.is_chat_group_member(uuid) to authenticated;
grant execute on function public.chat_group_profiles(uuid) to authenticated;
grant execute on function public.can_manage_chat_group(uuid) to authenticated;
grant execute on function public.search_chat_group_candidates(uuid, text) to authenticated;

grant select on public.chat_groups to authenticated;
grant select, insert, update, delete on public.chat_group_members to authenticated;
grant select, insert on public.chat_group_messages to authenticated;

drop policy if exists "Members can view chat groups" on public.chat_groups;
create policy "Members can view chat groups"
  on public.chat_groups for select
  to authenticated
  using (public.is_chat_group_member(id));

drop policy if exists "Members can view chat group members" on public.chat_group_members;
create policy "Members can view chat group members"
  on public.chat_group_members for select
  to authenticated
  using (public.is_chat_group_member(group_id));

drop policy if exists "Members can mark chat group read" on public.chat_group_members;
create policy "Members can mark chat group read"
  on public.chat_group_members for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Admins can add chat group members" on public.chat_group_members;
create policy "Admins can add chat group members"
  on public.chat_group_members for insert
  to authenticated
  with check (public.can_manage_chat_group(group_id));

drop policy if exists "Admins can remove chat group members" on public.chat_group_members;
create policy "Admins can remove chat group members"
  on public.chat_group_members for delete
  to authenticated
  using (public.can_manage_chat_group(group_id));

drop policy if exists "Members can view chat group messages" on public.chat_group_messages;
create policy "Members can view chat group messages"
  on public.chat_group_messages for select
  to authenticated
  using (public.is_chat_group_member(group_id));

drop policy if exists "Members can post chat group messages" on public.chat_group_messages;
create policy "Members can post chat group messages"
  on public.chat_group_messages for insert
  to authenticated
  with check (
    author_id = auth.uid()
    and public.is_chat_group_member(group_id)
    and (
      (sender = 'user' and not public.is_entrenador())
      or (sender = 'trainer' and public.is_entrenador())
    )
  );
