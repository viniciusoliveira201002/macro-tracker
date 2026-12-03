import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { calculateDailyTargets } from '../utils/bodyMetrics'
import { getTodayISO } from '../utils/macros'

const emptyProfile = {
  sex: '',
  age_years: '',
  height_cm: '',
  activity_level: 'moderate',
  goal_mode: 'maintain',
  water_goal_ml: 5000,
}

const measurementFields = [
  { key: 'waist_cm', label: 'Cintura (cm)' },
  { key: 'hip_cm', label: 'Quadril (cm)' },
  { key: 'chest_cm', label: 'Peito (cm)' },
  { key: 'arm_cm', label: 'Braço (cm)' },
  { key: 'thigh_cm', label: 'Coxa (cm)' },
]

export default function BodyMeasurements({ onGoalsChanged }) {
  const [profile, setProfile] = useState(emptyProfile)
  const [measurements, setMeasurements] = useState([])
  const [measurementForm, setMeasurementForm] = useState({
    recorded_at: getTodayISO(),
    weight_kg: '',
    waist_cm: '',
    hip_cm: '',
    chest_cm: '',
    arm_cm: '',
    thigh_cm: '',
  })
  const [loading, setLoading] = useState(true)
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingMeasurement, setSavingMeasurement] = useState(false)
  const [profileSaved, setProfileSaved] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  function updateProfileField(field, value) {
    setProfile((current) => ({ ...current, [field]: value }))
    setProfileSaved(false)
  }

  const loadData = useCallback(async () => {
    const [profileResult, measurementsResult] = await Promise.all([
      supabase.from('body_profiles').select('*').maybeSingle(),
      supabase
        .from('body_measurements')
        .select('*')
        .order('recorded_at', { ascending: false })
        .order('created_at', { ascending: false }),
    ])

    if (profileResult.error || measurementsResult.error) {
      setError(profileResult.error?.message || measurementsResult.error?.message)
    } else {
      if (profileResult.data) {
        setProfile({
          sex: profileResult.data.sex,
          age_years: profileResult.data.age_years,
          height_cm: profileResult.data.height_cm,
          activity_level: profileResult.data.activity_level,
          goal_mode: profileResult.data.goal_mode,
          water_goal_ml: profileResult.data.water_goal_ml,
        })
        setProfileSaved(true)
      }
      setMeasurements(measurementsResult.data || [])
    }
    // This state update follows the completed asynchronous requests.
    setLoading(false)
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  async function handleSaveProfile(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setSavingProfile(true)

    const payload = {
      sex: profile.sex,
      age_years: Number(profile.age_years),
      height_cm: Number(profile.height_cm),
      activity_level: profile.activity_level,
      goal_mode: profile.goal_mode,
      water_goal_ml: Number(profile.water_goal_ml),
      updated_at: new Date().toISOString(),
    }

    try {
      const { error: saveError } = await supabase
        .from('body_profiles')
        .upsert(payload, { onConflict: 'user_id' })
      if (saveError) throw saveError
      setProfileSaved(true)

      if (measurements.length > 0) {
        const latest = measurements[0]
        const targets = calculateDailyTargets(payload, latest.weight_kg)
        const { calories, protein, carbs, fat } = targets
        const { error: goalError } = await supabase.from('daily_goals').insert({
          calories,
          protein,
          carbs,
          fat,
          effective_date: getTodayISO(),
          source_measurement_id: latest.id,
        })
        if (goalError) throw goalError
        await onGoalsChanged()
      }
      setNotice(
        measurements.length > 0
          ? 'Perfil salvo. As metas foram atualizadas com o peso mais recente.'
          : 'Perfil salvo. Registre seu peso para calcular as primeiras metas.'
      )
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSavingProfile(false)
    }
  }

  async function handleAddMeasurement(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setSavingMeasurement(true)

    try {
      const targets = calculateDailyTargets(profile, measurementForm.weight_kg)
      const parameters = {
        p_recorded_at: measurementForm.recorded_at,
        p_weight_kg: Number(measurementForm.weight_kg),
        p_waist_cm: measurementForm.waist_cm ? Number(measurementForm.waist_cm) : null,
        p_hip_cm: measurementForm.hip_cm ? Number(measurementForm.hip_cm) : null,
        p_chest_cm: measurementForm.chest_cm ? Number(measurementForm.chest_cm) : null,
        p_arm_cm: measurementForm.arm_cm ? Number(measurementForm.arm_cm) : null,
        p_thigh_cm: measurementForm.thigh_cm ? Number(measurementForm.thigh_cm) : null,
        p_calories: targets.calories,
        p_protein: targets.protein,
        p_carbs: targets.carbs,
        p_fat: targets.fat,
      }
      const { error: saveError } = await supabase.rpc('record_body_measurement', parameters)
      if (saveError) throw saveError

      setMeasurementForm({
        recorded_at: getTodayISO(),
        weight_kg: '',
        waist_cm: '',
        hip_cm: '',
        chest_cm: '',
        arm_cm: '',
        thigh_cm: '',
      })
      setNotice(`Registro salvo. TMB estimada: ${targets.bmr} kcal; metas atualizadas.`)
      setLoading(true)
      await loadData()
      await onGoalsChanged()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSavingMeasurement(false)
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold">Medidas corporais</h2>
        <p className="text-sm text-zinc-400 mt-1">
          Histórico privado de peso e circunferências. Altura e perfil são configurados uma vez.
        </p>
      </div>

      {error && <p role="alert" className="bg-rose-950/60 border border-rose-900 rounded-lg p-3 text-sm text-rose-300">{error}</p>}
      {notice && <p role="status" className="bg-emerald-950/60 border border-emerald-900 rounded-lg p-3 text-sm text-emerald-300">{notice}</p>}

      <form onSubmit={handleSaveProfile} className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-4">
        <div>
          <h3 className="font-semibold">Perfil para cálculo energético</h3>
          <p className="text-xs text-zinc-500 mt-1">
            Equação Mifflin–St Jeor; idade em anos, altura em cm e peso em kg.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs text-zinc-400">Sexo usado pela equação</span>
            <select
              required
              value={profile.sex}
              onChange={(event) => updateProfileField('sex', event.target.value)}
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
            >
              <option value="">Selecione</option>
              <option value="female">Feminino</option>
              <option value="male">Masculino</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-zinc-400">Idade (anos)</span>
            <input
              type="number"
              min="15"
              max="100"
              required
              value={profile.age_years}
              onChange={(event) => updateProfileField('age_years', event.target.value)}
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-zinc-400">Altura fixa (cm)</span>
            <input
              type="number"
              min="100"
              max="250"
              step="0.1"
              required
              value={profile.height_cm}
              onChange={(event) => updateProfileField('height_cm', event.target.value)}
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-zinc-400">Nível de atividade</span>
            <select
              value={profile.activity_level}
              onChange={(event) => updateProfileField('activity_level', event.target.value)}
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
            >
              <option value="sedentary">Sedentário</option>
              <option value="light">Levemente ativo</option>
              <option value="moderate">Moderadamente ativo</option>
              <option value="active">Muito ativo</option>
              <option value="very_active">Extremamente ativo</option>
            </select>
          </label>
          <label className="block space-y-1 sm:col-span-2">
            <span className="text-xs text-zinc-400">Objetivo calórico</span>
            <select
              value={profile.goal_mode}
              onChange={(event) => updateProfileField('goal_mode', event.target.value)}
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
            >
              <option value="maintain">Manter (TDEE)</option>
              <option value="lose">Perder peso (TDEE - 15%)</option>
              <option value="gain">Ganhar peso (TDEE + 10%)</option>
            </select>
          </label>
          <label className="block space-y-1 sm:col-span-2">
            <span className="text-xs text-zinc-400">Meta diária de água (ml)</span>
            <input
              type="number"
              min="500"
              max="10000"
              step="250"
              required
              value={profile.water_goal_ml}
              onChange={(event) => updateProfileField('water_goal_ml', event.target.value)}
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
            />
          </label>
        </div>
        <p className="text-xs text-zinc-500">
          Proteína: 1,8 g/kg; gordura: 0,8 g/kg; carboidratos completam as calorias. Você pode ajustar as metas manualmente na aba Refeições.
        </p>
        <button
          type="submit"
          disabled={savingProfile || loading}
          className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg"
        >
          {savingProfile ? 'Salvando...' : 'Salvar perfil'}
        </button>
      </form>

      <form onSubmit={handleAddMeasurement} className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-4">
        <div>
          <h3 className="font-semibold">Novo registro</h3>
          <p className="text-xs text-zinc-500 mt-1">Cada pesagem cria uma nova versão histórica das metas diárias.</p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <label className="block space-y-1">
            <span className="text-xs text-zinc-400">Data</span>
            <input
              type="date"
              required
              value={measurementForm.recorded_at}
              onChange={(event) => setMeasurementForm((current) => ({ ...current, recorded_at: event.target.value }))}
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-zinc-400">Peso (kg)</span>
            <input
              type="number"
              min="1"
              max="500"
              step="0.1"
              required
              value={measurementForm.weight_kg}
              onChange={(event) => setMeasurementForm((current) => ({ ...current, weight_kg: event.target.value }))}
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
            />
          </label>
          {measurementFields.map((field) => (
            <label key={field.key} className="block space-y-1">
              <span className="text-xs text-zinc-400">{field.label} (opcional)</span>
              <input
                type="number"
                min="1"
                max="300"
                step="0.1"
                value={measurementForm[field.key]}
                onChange={(event) => setMeasurementForm((current) => ({ ...current, [field.key]: event.target.value }))}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
              />
            </label>
          ))}
        </div>
        <button
          type="submit"
          disabled={savingMeasurement || loading || !profileSaved}
          className="bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg"
        >
          {savingMeasurement ? 'Salvando...' : 'Registrar peso e medidas'}
        </button>
        {!profileSaved && (
          <p className="text-xs text-amber-400">Salve o perfil acima antes de registrar a pesagem.</p>
        )}
      </form>

      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-800">
          <h3 className="font-semibold">Histórico</h3>
        </div>
        {loading ? (
          <p className="p-4 text-sm text-zinc-500">Carregando medidas...</p>
        ) : measurements.length === 0 ? (
          <p className="p-4 text-sm text-zinc-500">Ainda não há registros de peso.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-sm">
              <thead className="text-xs text-zinc-400 bg-zinc-950/60">
                <tr>
                  <th className="text-left font-medium px-4 py-3">Data</th>
                  <th className="text-right font-medium px-4 py-3">Peso</th>
                  {measurementFields.map((field) => (
                    <th key={field.key} className="text-right font-medium px-4 py-3">
                      {field.label.replace(' (cm)', '')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {measurements.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-4 py-3">{entry.recorded_at}</td>
                    <td className="px-4 py-3 text-right">{Number(entry.weight_kg).toFixed(1)} kg</td>
                    {measurementFields.map((field) => (
                      <td key={field.key} className="px-4 py-3 text-right">
                        {entry[field.key] == null ? '—' : `${Number(entry[field.key]).toFixed(1)} cm`}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}
