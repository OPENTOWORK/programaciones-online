-- El administrador asigna o cambia el entrenador o administrador responsable de un atleta.

create or replace function public.assign_athlete_staff(p_athlete_id uuid, p_staff_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  staff_role text;
  athlete_role text;
  current_stage_name text;
  target_stage uuid;
  next_position integer;
begin
  if not public.is_administrador() then
    raise exception 'Solo un administrador puede asignar entrenadores';
  end if;

  select r.slug
  into staff_role
  from public."Perfil" p
  join public.roles r on r.id = p.id_roles
  where p.id = p_staff_id;

  if staff_role is null or staff_role not in ('entrenador', 'administrador') then
    raise exception 'El responsable debe ser entrenador o administrador';
  end if;

  select r.slug
  into athlete_role
  from public."Perfil" p
  join public.roles r on r.id = p.id_roles
  where p.id = p_athlete_id;

  if athlete_role is distinct from 'atleta' then
    raise exception 'Solo se puede asignar un atleta';
  end if;

  if not exists (
    select 1
    from public.trainer_crm_stages s
    where s.trainer_id = p_staff_id
  ) then
    insert into public.trainer_crm_stages (trainer_id, name, position)
    values
      (p_staff_id, 'Registrado', 0),
      (p_staff_id, 'Contactado', 1),
      (p_staff_id, 'Propuesta enviada', 2),
      (p_staff_id, 'Cliente activo', 3);
  end if;

  select s.name
  into current_stage_name
  from public.trainer_crm_leads l
  join public.trainer_crm_stages s on s.id = l.stage_id
  where l.athlete_id = p_athlete_id;

  if staff_role = 'administrador' then
    select s.id
    into target_stage
    from public.trainer_crm_stages s
    where s.trainer_id = p_staff_id
      and lower(trim(s.name)) = 'cliente activo'
    limit 1;
  end if;

  if target_stage is null then
    select s.id
    into target_stage
    from public.trainer_crm_stages s
    where s.trainer_id = p_staff_id
      and current_stage_name is not null
      and lower(trim(s.name)) = lower(trim(current_stage_name))
      and coalesce(s.system_key, '') not in ('ceded_client', 'gyms')
      and s.role_slug is null
    limit 1;
  end if;

  if target_stage is null then
    select s.id
    into target_stage
    from public.trainer_crm_stages s
    where s.trainer_id = p_staff_id
      and lower(trim(s.name)) = 'registrado'
    limit 1;
  end if;

  if target_stage is null then
    select s.id
    into target_stage
    from public.trainer_crm_stages s
    where s.trainer_id = p_staff_id
      and s.role_slug is null
      and coalesce(s.system_key, '') not in ('ceded_client', 'gyms')
    order by s.position
    limit 1;
  end if;

  if target_stage is null then
    raise exception 'El tablero del responsable no tiene columnas';
  end if;

  select coalesce(max(l.position), -1) + 1
  into next_position
  from public.trainer_crm_leads l
  where l.stage_id = target_stage
    and l.athlete_id is distinct from p_athlete_id
    and l.archived_at is null;

  insert into public.trainer_crm_leads (
    trainer_id,
    assigned_trainer_id,
    athlete_id,
    stage_id,
    position,
    archived_at,
    updated_at
  )
  values (
    p_staff_id,
    p_staff_id,
    p_athlete_id,
    target_stage,
    next_position,
    null,
    now()
  )
  on conflict (athlete_id) do update
  set
    trainer_id = excluded.trainer_id,
    assigned_trainer_id = excluded.assigned_trainer_id,
    stage_id = excluded.stage_id,
    position = excluded.position,
    archived_at = null,
    updated_at = now();
end;
$$;

revoke all on function public.assign_athlete_staff(uuid, uuid) from public;
grant execute on function public.assign_athlete_staff(uuid, uuid) to authenticated;
