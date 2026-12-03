create table if not exists public.body_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  sex text not null check (sex in ('female', 'male')),
  age_years integer not null check (age_years between 15 and 100),
  height_cm numeric(5,2) not null check (height_cm between 100 and 250),
  activity_level text not null check (
    activity_level in ('sedentary', 'light', 'moderate', 'active', 'very_active')
  ),
  goal_mode text not null check (goal_mode in ('maintain', 'lose', 'gain')),
  updated_at timestamptz not null default now()
);

create table if not exists public.body_measurements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  recorded_at date not null default current_date,
  weight_kg numeric(6,2) not null check (weight_kg > 0),
  waist_cm numeric(6,2) check (waist_cm > 0),
  hip_cm numeric(6,2) check (hip_cm > 0),
  chest_cm numeric(6,2) check (chest_cm > 0),
  arm_cm numeric(6,2) check (arm_cm > 0),
  thigh_cm numeric(6,2) check (thigh_cm > 0),
  created_at timestamptz not null default now()
);

alter table public.daily_goals
  add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.daily_goals
  add column if not exists effective_date date not null default current_date;
alter table public.daily_goals
  add column if not exists source_measurement_id uuid
  references public.body_measurements(id) on delete set null;
alter table public.daily_goals
  alter column user_id set default auth.uid();

alter table public.daily_logs
  add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.daily_logs
  alter column user_id set default auth.uid();

create or replace function public.claim_legacy_macro_data()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication is required to claim legacy tracker data.';
  end if;

  if not exists (select 1 from public.daily_goals where user_id is null)
     and not exists (select 1 from public.daily_logs where user_id is null) then
    return;
  end if;

  if (select count(*) from auth.users) <> 1 then
    raise exception 'Legacy data can only be claimed automatically by the first account.';
  end if;

  update public.daily_goals
  set user_id = current_user_id
  where user_id is null;

  update public.daily_logs
  set user_id = current_user_id
  where user_id is null;
end;
$$;

create or replace function public.record_body_measurement(
  p_recorded_at date,
  p_weight_kg numeric,
  p_waist_cm numeric,
  p_hip_cm numeric,
  p_chest_cm numeric,
  p_arm_cm numeric,
  p_thigh_cm numeric,
  p_calories numeric,
  p_protein numeric,
  p_carbs numeric,
  p_fat numeric
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  measurement_id uuid;
begin
  if current_user_id is null then
    raise exception 'Authentication is required to record body measurements.';
  end if;

  if p_weight_kg <= 0 or p_calories <= 0 or p_protein < 0 or p_carbs < 0 or p_fat < 0 then
    raise exception 'Measurement and goal values must be non-negative, with positive weight and calories.';
  end if;

  insert into public.body_measurements (
    user_id, recorded_at, weight_kg, waist_cm, hip_cm, chest_cm, arm_cm, thigh_cm
  )
  values (
    current_user_id, p_recorded_at, p_weight_kg, p_waist_cm, p_hip_cm, p_chest_cm, p_arm_cm, p_thigh_cm
  )
  returning id into measurement_id;

  insert into public.daily_goals (
    user_id, effective_date, source_measurement_id, calories, protein, carbs, fat, updated_at
  )
  values (
    current_user_id, p_recorded_at, measurement_id, p_calories, p_protein, p_carbs, p_fat, now()
  );

  return measurement_id;
end;
$$;

do $$
declare
  existing_policy record;
begin
  for existing_policy in
    select policyname, tablename
    from pg_policies
    where schemaname = 'public'
      and tablename in ('daily_goals', 'daily_logs')
  loop
    execute format(
      'drop policy %I on public.%I',
      existing_policy.policyname,
      existing_policy.tablename
    );
  end loop;
end;
$$;

alter table public.daily_goals enable row level security;
alter table public.daily_logs enable row level security;
alter table public.body_profiles enable row level security;
alter table public.body_measurements enable row level security;

drop policy if exists body_profiles_manage_own on public.body_profiles;
drop policy if exists body_measurements_select_own on public.body_measurements;
drop policy if exists body_measurements_insert_own on public.body_measurements;
create policy daily_goals_select_own on public.daily_goals
  for select to authenticated using (user_id = (select auth.uid()));
create policy daily_goals_insert_own on public.daily_goals
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy daily_logs_manage_own on public.daily_logs
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy body_profiles_manage_own on public.body_profiles
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy body_measurements_select_own on public.body_measurements
  for select to authenticated using (user_id = (select auth.uid()));
create policy body_measurements_insert_own on public.body_measurements
  for insert to authenticated with check (user_id = (select auth.uid()));

revoke all on table public.daily_goals, public.daily_logs,
  public.body_profiles, public.body_measurements,
  public.foods, public.meal_templates, public.meal_template_items
  from anon, authenticated;

grant usage on schema public to authenticated;
grant select, insert on table public.daily_goals to authenticated;
grant select, insert, update, delete on table public.daily_logs to authenticated;
grant select, insert, update on table public.body_profiles to authenticated;
grant select, insert on table public.body_measurements to authenticated;
grant select, insert on table public.foods to authenticated;
grant select on table public.meal_templates, public.meal_template_items to authenticated;

revoke all on function public.claim_legacy_macro_data() from public, anon;
grant execute on function public.claim_legacy_macro_data() to authenticated;
revoke all on function public.record_body_measurement(
  date, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric
) from public, anon;
grant execute on function public.record_body_measurement(
  date, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric
) to authenticated;
