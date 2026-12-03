alter table public.training_entries
  drop constraint if exists training_entries_muscle_group_check;

alter table public.training_entries
  add constraint training_entries_muscle_group_check check (muscle_group in (
    'peito', 'costas', 'ombros', 'biceps', 'triceps',
    'quadriceps', 'posterior_coxa', 'gluteos', 'panturrilhas', 'abdomen',
    'pescoco', 'antebraco'
  ));
