-- Adiciona a circunferência da panturrilha às medidas corporais.

alter table public.body_measurements
  add column if not exists calf_cm numeric(6,2) check (calf_cm > 0);

-- A função ganha o parâmetro p_calf_cm. A versão antiga (11 parâmetros) é
-- removida para que chamadas com argumentos nomeados não fiquem ambíguas.
drop function if exists public.record_body_measurement(
  date, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric
);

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
  p_fat numeric,
  p_calf_cm numeric default null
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
    user_id, recorded_at, weight_kg, waist_cm, hip_cm, chest_cm, arm_cm, thigh_cm, calf_cm
  )
  values (
    current_user_id, p_recorded_at, p_weight_kg, p_waist_cm, p_hip_cm, p_chest_cm, p_arm_cm,
    p_thigh_cm, p_calf_cm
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

revoke all on function public.record_body_measurement(
  date, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric
) from public, anon;
grant execute on function public.record_body_measurement(
  date, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric
) to authenticated;
