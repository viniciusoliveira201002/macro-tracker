alter table public.body_profiles
  add column if not exists water_goal_ml integer not null default 5000
  check (water_goal_ml between 500 and 10000);

alter table public.daily_logs
  add column if not exists meal_entry_id uuid;

with legacy_groups as (
  select
    user_id,
    log_date,
    meal_label,
    created_at,
    gen_random_uuid() as meal_entry_id
  from public.daily_logs
  where meal_entry_id is null
  group by user_id, log_date, meal_label, created_at
)
update public.daily_logs as logs
set meal_entry_id = legacy_groups.meal_entry_id
from legacy_groups
where logs.meal_entry_id is null
  and logs.user_id is not distinct from legacy_groups.user_id
  and logs.log_date = legacy_groups.log_date
  and logs.meal_label = legacy_groups.meal_label
  and logs.created_at = legacy_groups.created_at;

alter table public.daily_logs
  alter column meal_entry_id set default gen_random_uuid(),
  alter column meal_entry_id set not null;

create index if not exists daily_logs_user_date_entry_idx
  on public.daily_logs (user_id, log_date, meal_entry_id);

create table if not exists public.water_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  log_date date not null default current_date,
  amount_ml integer not null check (amount_ml between 1 and 10000),
  created_at timestamptz not null default now()
);

alter table public.water_logs enable row level security;

drop policy if exists water_logs_select_own on public.water_logs;
drop policy if exists water_logs_insert_own on public.water_logs;
drop policy if exists water_logs_delete_own on public.water_logs;

create policy water_logs_select_own on public.water_logs
  for select to authenticated using (user_id = (select auth.uid()));
create policy water_logs_insert_own on public.water_logs
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy water_logs_delete_own on public.water_logs
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on table public.water_logs from anon, authenticated;
grant select, insert, delete on table public.water_logs to authenticated;
