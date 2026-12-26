-- El administrador necesita ver las columnas de los demás tableros
-- para mostrar a los atletas de otro administrador en su etapa real.

drop policy if exists "Admins can view all stages" on public.trainer_crm_stages;
create policy "Admins can view all stages"
  on public.trainer_crm_stages for select
  to authenticated
  using (public.is_administrador());
