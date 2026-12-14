-- Catálogo de exercícios por usuário, para padronizar nomes e acompanhar a
-- progressão de carga de cada exercício.

create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  muscle_group text not null,
  muscle_subgroup text,
  created_at timestamptz not null default now()
);

alter table public.exercises
  drop constraint if exists exercises_muscle_group_check;
alter table public.exercises
  add constraint exercises_muscle_group_check check (muscle_group in (
    'peito', 'costas', 'ombros', 'biceps', 'triceps',
    'quadriceps', 'posterior_coxa', 'gluteos', 'panturrilhas', 'abdomen',
    'pescoco', 'antebraco'
  ));

alter table public.exercises
  drop constraint if exists exercises_muscle_subgroup_check;
alter table public.exercises
  add constraint exercises_muscle_subgroup_check check (
    muscle_subgroup is null
    or muscle_subgroup in (
      'peitoral_superior', 'peitoral_medial', 'peitoral_inferior',
      'dorsal', 'upper_back', 'eretores_coluna', 'trapezio',
      'ombro_anterior', 'ombro_medial', 'ombro_posterior',
      'biceps', 'triceps', 'quadriceps', 'posterior_coxa', 'gluteos',
      'panturrilhas', 'abdomen_supra', 'abdomen_infra', 'pescoco',
      'braquiorradial', 'flexores_antebraco', 'extensores_antebraco',
      'pronadores_antebraco'
    )
  );

-- Um nome por usuário, sem diferenciar maiúsculas/minúsculas nem espaços nas pontas.
create unique index if not exists exercises_user_name_idx
  on public.exercises (user_id, lower(btrim(name)));

alter table public.training_entries
  add column if not exists exercise_id uuid references public.exercises(id) on delete restrict;

create index if not exists training_entries_user_exercise_idx
  on public.training_entries (user_id, exercise_id, performed_at desc);

-- Cria o catálogo a partir dos nomes já registrados. Nomes que diferem só em
-- maiúsculas/minúsculas ou espaços viram um único exercício; a grafia e o
-- grupo muscular usados são os do registro mais recente.
insert into public.exercises (user_id, name, muscle_group, muscle_subgroup, created_at)
select distinct on (user_id, lower(btrim(exercise_name)))
  user_id,
  btrim(exercise_name),
  muscle_group,
  muscle_subgroup,
  created_at
from public.training_entries
where exercise_id is null
order by user_id, lower(btrim(exercise_name)), performed_at desc, created_at desc
on conflict do nothing;

update public.training_entries as entries
set exercise_id = exercises.id
from public.exercises
where entries.exercise_id is null
  and exercises.user_id = entries.user_id
  and lower(btrim(exercises.name)) = lower(btrim(entries.exercise_name));

-- Renomeia/reclassifica um exercício e propaga para os registros existentes.
create or replace function public.update_exercise(
  p_exercise_id uuid,
  p_name text,
  p_muscle_group text,
  p_muscle_subgroup text
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.exercises
  set name = btrim(p_name),
      muscle_group = p_muscle_group,
      muscle_subgroup = p_muscle_subgroup
  where id = p_exercise_id
    and user_id = auth.uid();

  if not found then
    raise exception 'Exercício não encontrado.';
  end if;

  update public.training_entries
  set exercise_name = btrim(p_name),
      muscle_group = p_muscle_group,
      muscle_subgroup = p_muscle_subgroup
  where exercise_id = p_exercise_id
    and user_id = auth.uid();
end;
$$;

-- Junta dois exercícios duplicados: os registros de p_source_id passam para
-- p_target_id e o exercício de origem é removido.
create or replace function public.merge_exercises(
  p_source_id uuid,
  p_target_id uuid
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target public.exercises%rowtype;
begin
  if p_source_id = p_target_id then
    raise exception 'Escolha dois exercícios diferentes.';
  end if;

  select * into target
  from public.exercises
  where id = p_target_id
    and user_id = auth.uid();

  if not found or not exists (
    select 1 from public.exercises where id = p_source_id and user_id = auth.uid()
  ) then
    raise exception 'Exercício não encontrado.';
  end if;

  update public.training_entries
  set exercise_id = target.id,
      exercise_name = target.name,
      muscle_group = target.muscle_group,
      muscle_subgroup = target.muscle_subgroup
  where exercise_id = p_source_id
    and user_id = auth.uid();

  delete from public.exercises
  where id = p_source_id
    and user_id = auth.uid();
end;
$$;

alter table public.exercises enable row level security;

drop policy if exists exercises_manage_own on public.exercises;
create policy exercises_manage_own on public.exercises
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on table public.exercises from anon, authenticated;
grant select, insert, update, delete on table public.exercises to authenticated;
grant update (exercise_id, exercise_name, muscle_group, muscle_subgroup)
  on table public.training_entries to authenticated;

revoke all on function public.update_exercise(uuid, text, text, text) from public, anon;
grant execute on function public.update_exercise(uuid, text, text, text) to authenticated;
revoke all on function public.merge_exercises(uuid, uuid) from public, anon;
grant execute on function public.merge_exercises(uuid, uuid) to authenticated;
