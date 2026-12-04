alter table public.training_entries
  add column if not exists session_id uuid,
  add column if not exists set_number integer;

update public.training_entries
set session_id = coalesce(session_id, gen_random_uuid()),
    set_number = coalesce(set_number, 1)
where session_id is null or set_number is null;

alter table public.training_entries
  alter column session_id set default gen_random_uuid(),
  alter column session_id set not null,
  alter column set_number set default 1,
  alter column set_number set not null;

alter table public.training_entries
  drop constraint if exists training_entries_set_number_check;

alter table public.training_entries
  add constraint training_entries_set_number_check
  check (set_number between 1 and 30);

create index if not exists training_entries_user_session_idx
  on public.training_entries (user_id, session_id, created_at desc);

create unique index if not exists training_entries_user_session_set_idx
  on public.training_entries (user_id, session_id, set_number);
