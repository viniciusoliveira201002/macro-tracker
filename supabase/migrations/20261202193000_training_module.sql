create table if not exists public.training_goals (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  muscle_set_targets jsonb not null default '{}'::jsonb
    check (jsonb_typeof(muscle_set_targets) = 'object'),
  cardio_sessions_target integer not null default 0
    check (cardio_sessions_target between 0 and 21),
  cardio_minutes_target integer not null default 0
    check (cardio_minutes_target between 0 and 10080),
  updated_at timestamptz not null default now()
);

create table if not exists public.training_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  performed_at date not null default current_date,
  exercise_name text not null check (char_length(btrim(exercise_name)) between 1 and 100),
  muscle_group text not null check (muscle_group in (
    'peito', 'costas', 'ombros', 'biceps', 'triceps',
    'quadriceps', 'posterior_coxa', 'gluteos', 'panturrilhas', 'abdomen'
  )),
  sets_count integer not null check (sets_count between 1 and 30),
  reps integer not null check (reps between 1 and 100),
  weight_kg numeric(7,2) not null check (weight_kg >= 0),
  created_at timestamptz not null default now()
);

create index if not exists training_entries_user_date_idx
  on public.training_entries (user_id, performed_at desc, created_at desc);

create table if not exists public.cardio_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  performed_at date not null default current_date,
  activity_name text not null check (char_length(btrim(activity_name)) between 1 and 100),
  duration_minutes integer not null check (duration_minutes between 1 and 1440),
  created_at timestamptz not null default now()
);

create index if not exists cardio_entries_user_date_idx
  on public.cardio_entries (user_id, performed_at desc, created_at desc);

alter table public.training_goals enable row level security;
alter table public.training_entries enable row level security;
alter table public.cardio_entries enable row level security;

drop policy if exists training_goals_manage_own on public.training_goals;
drop policy if exists training_entries_manage_own on public.training_entries;
drop policy if exists cardio_entries_manage_own on public.cardio_entries;

create policy training_goals_manage_own on public.training_goals
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy training_entries_manage_own on public.training_entries
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy cardio_entries_manage_own on public.cardio_entries
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on table public.training_goals, public.training_entries, public.cardio_entries
  from anon, authenticated;
grant select, insert, update on table public.training_goals to authenticated;
grant select, insert, delete on table public.training_entries, public.cardio_entries
  to authenticated;
