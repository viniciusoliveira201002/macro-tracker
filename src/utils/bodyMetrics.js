// Circunferências registradas na aba Medidas. `column` é o nome no banco e
// `seriesKey` o nome usado nas séries dos gráficos e relatórios.
export const circumferenceFields = [
  { column: 'waist_cm', seriesKey: 'waistCm', label: 'Cintura' },
  { column: 'hip_cm', seriesKey: 'hipCm', label: 'Quadril' },
  { column: 'chest_cm', seriesKey: 'chestCm', label: 'Peito' },
  { column: 'arm_cm', seriesKey: 'armCm', label: 'Braço' },
  { column: 'thigh_cm', seriesKey: 'thighCm', label: 'Coxa' },
  { column: 'calf_cm', seriesKey: 'calfCm', label: 'Panturrilha' },
]

export const bodyMetricFields = [
  { column: 'weight_kg', seriesKey: 'weightKg', label: 'Peso', unit: 'kg' },
  ...circumferenceFields.map((field) => ({ ...field, unit: 'cm' })),
]

export const bodyMeasurementColumns = [
  'recorded_at',
  'created_at',
  ...bodyMetricFields.map((field) => field.column),
].join(', ')

const activityFactors = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
}

const goalFactors = {
  maintain: 1,
  lose: 0.85,
  gain: 1.1,
}

export function calculateDailyTargets(profile, weightKg) {
  const age = Number(profile.age_years)
  const height = Number(profile.height_cm)
  const weight = Number(weightKg)
  const activityFactor = activityFactors[profile.activity_level]
  const goalFactor = goalFactors[profile.goal_mode]

  if (
    !['male', 'female'].includes(profile.sex) ||
    !Number.isFinite(age) ||
    age <= 0 ||
    !Number.isFinite(height) ||
    height <= 0 ||
    !Number.isFinite(weight) ||
    weight <= 0 ||
    !activityFactor ||
    !goalFactor
  ) {
    throw new Error('Complete os dados do perfil e informe um peso válido.')
  }

  const sexAdjustment = profile.sex === 'male' ? 5 : -161
  const bmr = 10 * weight + 6.25 * height - 5 * age + sexAdjustment
  const calories = Math.round(bmr * activityFactor * goalFactor)
  const protein = Math.round(weight * 1.8)
  const fat = Math.round(weight * 0.8)
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4))

  if (calories <= 0 || protein * 4 + fat * 9 > calories) {
    throw new Error('O perfil gera metas incompatíveis; revise idade, altura, peso e objetivo.')
  }

  return { calories, protein, carbs, fat, bmr: Math.round(bmr) }
}
