alter table public.training_entries
  add column if not exists muscle_subgroup text;

alter table public.training_entries
  drop constraint if exists training_entries_muscle_subgroup_check;

alter table public.training_entries
  add constraint training_entries_muscle_subgroup_check
  check (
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

create index if not exists training_entries_user_subgroup_idx
  on public.training_entries (user_id, muscle_subgroup, performed_at desc);
