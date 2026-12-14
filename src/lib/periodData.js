import { supabase } from './supabase'
import { bodyMeasurementColumns } from '../utils/bodyMetrics'

const PAGE_SIZE = 1000

// O PostgREST devolve no máximo 1.000 linhas por consulta; períodos longos de
// treino passam disso, então a leitura é feita em páginas.
async function fetchAllRows(buildQuery) {
  const rows = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await buildQuery().range(from, from + PAGE_SIZE - 1)
    if (error) throw error
    rows.push(...(data || []))
    if (!data || data.length < PAGE_SIZE) return rows
  }
}

// Carrega tudo o que o painel e os relatórios usam para um período.
// Medidas, metas e treinos incluem também o histórico anterior ao início:
// servem para o peso vigente, a meta vigente e a detecção de recordes.
export async function fetchPeriodData(startDate, endDate) {
  const [logs, waterLogs, measurements, goals, trainingEntries, cardioEntries, profile, trainingGoals] =
    await Promise.all([
      fetchAllRows(() =>
        supabase
          .from('daily_logs')
          .select('log_date, calculated_kcal, calculated_prot, calculated_carb, calculated_fat')
          .gte('log_date', startDate)
          .lte('log_date', endDate)
          .order('log_date', { ascending: true })
          .order('id', { ascending: true })
      ),
      fetchAllRows(() =>
        supabase
          .from('water_logs')
          .select('log_date, amount_ml')
          .gte('log_date', startDate)
          .lte('log_date', endDate)
          .order('log_date', { ascending: true })
          .order('id', { ascending: true })
      ),
      fetchAllRows(() =>
        supabase
          .from('body_measurements')
          .select(bodyMeasurementColumns)
          .lte('recorded_at', endDate)
          .order('recorded_at', { ascending: true })
          .order('created_at', { ascending: true })
      ),
      fetchAllRows(() =>
        supabase
          .from('daily_goals')
          .select('effective_date, updated_at, calories, protein, carbs, fat')
          .lte('effective_date', endDate)
          .order('effective_date', { ascending: true })
          .order('updated_at', { ascending: true })
      ),
      fetchAllRows(() =>
        supabase
          .from('training_entries')
          .select(
            'id, session_id, exercise_id, exercise_name, muscle_group, muscle_subgroup, performed_at, created_at, set_number, sets_count, reps, weight_kg'
          )
          .lte('performed_at', endDate)
          .order('performed_at', { ascending: true })
          .order('id', { ascending: true })
      ),
      fetchAllRows(() =>
        supabase
          .from('cardio_entries')
          .select('performed_at, activity_name, duration_minutes')
          .gte('performed_at', startDate)
          .lte('performed_at', endDate)
          .order('performed_at', { ascending: true })
          .order('id', { ascending: true })
      ),
      supabase.from('body_profiles').select('*').maybeSingle(),
      supabase.from('training_goals').select('*').maybeSingle(),
    ])

  if (profile.error) throw profile.error
  if (trainingGoals.error) throw trainingGoals.error

  return {
    startDate,
    endDate,
    logs,
    waterLogs,
    measurements,
    goals,
    trainingEntries,
    cardioEntries,
    profile: profile.data,
    trainingGoals: trainingGoals.data,
    waterGoalMl: profile.data?.water_goal_ml || 5000,
  }
}
