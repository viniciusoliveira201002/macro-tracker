import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { supabase } from '../lib/supabase'
import { buildDashboardSeries, getDashboardDates } from '../utils/dashboardMetrics'
import { getTodayISO } from '../utils/macros'

const rangeOptions = [7, 30, 90]
const bodyMetrics = [
  { key: 'weightKg', label: 'Peso', unit: 'kg', color: '#34d399' },
  { key: 'waistCm', label: 'Cintura', unit: 'cm', color: '#38bdf8' },
  { key: 'hipCm', label: 'Quadril', unit: 'cm', color: '#a78bfa' },
  { key: 'chestCm', label: 'Peito', unit: 'cm', color: '#fb7185' },
  { key: 'armCm', label: 'Braço', unit: 'cm', color: '#fbbf24' },
  { key: 'thighCm', label: 'Coxa', unit: 'cm', color: '#2dd4bf' },
]

function ChartPanel({ title, description, children }) {
  return (
    <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-3 transition-transform hover:-translate-y-0.5">
      <div>
        <h2 className="font-semibold">{title}</h2>
        {description && <p className="text-xs text-zinc-500 mt-1">{description}</p>}
      </div>
      {children}
    </section>
  )
}

function EmptyChart({ children }) {
  return (
    <div className="h-[260px] flex items-center justify-center rounded-lg border border-dashed border-zinc-800 text-sm text-zinc-500 text-center px-6">
      {children}
    </div>
  )
}

export default function Dashboard() {
  const [rangeDays, setRangeDays] = useState(30)
  const [bodyMetricKey, setBodyMetricKey] = useState('weightKg')
  const [series, setSeries] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const bodyMetric = bodyMetrics.find((metric) => metric.key === bodyMetricKey)

  useEffect(() => {
    let active = true
    const endDate = getTodayISO()
    const dates = getDashboardDates(rangeDays, endDate)
    const startDate = dates[0]

    async function loadDashboard() {
      const [logsResult, waterResult, measurementsResult, goalsResult, profileResult] =
        await Promise.all([
          supabase
            .from('daily_logs')
            .select('log_date, calculated_kcal, calculated_prot, calculated_carb, calculated_fat')
            .gte('log_date', startDate)
            .lte('log_date', endDate)
            .order('log_date', { ascending: true }),
          supabase
            .from('water_logs')
            .select('log_date, amount_ml')
            .gte('log_date', startDate)
            .lte('log_date', endDate)
            .order('log_date', { ascending: true }),
          supabase
            .from('body_measurements')
            .select('recorded_at, created_at, weight_kg, waist_cm, hip_cm, chest_cm, arm_cm, thigh_cm')
            .gte('recorded_at', startDate)
            .lte('recorded_at', endDate)
            .order('recorded_at', { ascending: true })
            .order('created_at', { ascending: true }),
          supabase
            .from('daily_goals')
            .select('effective_date, updated_at, calories, protein, carbs, fat')
            .lte('effective_date', endDate)
            .order('effective_date', { ascending: true })
            .order('updated_at', { ascending: true }),
          supabase.from('body_profiles').select('water_goal_ml').maybeSingle(),
        ])

      const failedRequest = [
        logsResult,
        waterResult,
        measurementsResult,
        goalsResult,
        profileResult,
      ].find((result) => result.error)

      if (!active) return
      if (failedRequest) {
        setError(failedRequest.error.message)
        setLoading(false)
        return
      }

      setSeries(
        buildDashboardSeries({
          dates,
          logs: logsResult.data || [],
          waterLogs: waterResult.data || [],
          measurements: measurementsResult.data || [],
          goals: goalsResult.data || [],
          waterGoalMl: profileResult.data?.water_goal_ml || 5000,
        })
      )
      setError('')
      setLoading(false)
    }

    loadDashboard()
    return () => {
      active = false
    }
  }, [rangeDays])

  const summaries = useMemo(() => {
    const bodyEntries = series.filter((day) => day[bodyMetricKey] != null)
    const loggedDays = series.filter((day) => day.calories > 0)
    const waterAverage =
      series.reduce((sum, day) => sum + day.waterLiters, 0) / (series.length || 1)
    const calorieAverage =
      loggedDays.reduce((sum, day) => sum + day.calories, 0) / (loggedDays.length || 1)
    const calorieTargetAverage =
      loggedDays.reduce((sum, day) => sum + (day.calorieTarget || 0), 0) /
      (loggedDays.length || 1)

    return {
      metricChange:
        bodyEntries.length > 1
          ? bodyEntries[bodyEntries.length - 1][bodyMetricKey] - bodyEntries[0][bodyMetricKey]
          : null,
      waterAverage,
      calorieAverage,
      calorieTargetAverage,
    }
  }, [series, bodyMetricKey])

  const macroSummary = useMemo(() => {
    const loggedDays = series.filter((day) => day.calories > 0)
    const count = loggedDays.length || 1
    return [
      {
        name: 'Proteína',
        consumed: loggedDays.reduce((sum, day) => sum + day.protein, 0) / count,
        target: loggedDays.reduce((sum, day) => sum + (day.proteinTarget || 0), 0) / count,
      },
      {
        name: 'Carboidrato',
        consumed: loggedDays.reduce((sum, day) => sum + day.carbs, 0) / count,
        target: loggedDays.reduce((sum, day) => sum + (day.carbsTarget || 0), 0) / count,
      },
      {
        name: 'Gordura',
        consumed: loggedDays.reduce((sum, day) => sum + day.fat, 0) / count,
        target: loggedDays.reduce((sum, day) => sum + (day.fatTarget || 0), 0) / count,
      },
    ]
  }, [series])

  const hasBodyData = series.some((day) => day[bodyMetricKey] != null)
  const hasWaterData = series.some((day) => day.waterLiters > 0)
  const hasCalorieData = series.some((day) => day.calories > 0)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Visão geral</h1>
          <p className="text-sm text-zinc-400 mt-1">Tendências e metas dos últimos dias.</p>
        </div>
        <div className="flex gap-1 bg-zinc-900 border border-zinc-800 rounded-lg p-1">
          {rangeOptions.map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => {
                setLoading(true)
                setRangeDays(days)
              }}
              className={`px-3 py-1.5 rounded-md text-sm transition ${
                rangeDays === days ? 'bg-emerald-700 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {days} dias
            </button>
          ))}
        </div>
      </div>

      {error && <p role="alert" className="bg-rose-950/60 border border-rose-900 rounded-lg p-3 text-sm text-rose-300">{error}</p>}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 transition-transform hover:-translate-y-0.5">
          <p className="text-xs text-zinc-500">Variação de {bodyMetric.label.toLowerCase()}</p>
          <p className="text-2xl font-bold mt-1">
            {summaries.metricChange == null
              ? '—'
              : `${summaries.metricChange > 0 ? '+' : ''}${summaries.metricChange.toFixed(1)} ${bodyMetric.unit}`}
          </p>
          <p className="text-xs text-zinc-500 mt-1">entre o primeiro e o último registro</p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 transition-transform hover:-translate-y-0.5">
          <p className="text-xs text-zinc-500">Média de água por dia</p>
          <p className="text-2xl font-bold mt-1">{summaries.waterAverage.toFixed(2)} L</p>
          <p className="text-xs text-zinc-500 mt-1">no período selecionado</p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 transition-transform hover:-translate-y-0.5">
          <p className="text-xs text-zinc-500">Média de calorias registradas</p>
          <p className="text-2xl font-bold mt-1">{Math.round(summaries.calorieAverage)} kcal</p>
          <p className="text-xs text-zinc-500 mt-1">
            meta média: {Math.round(summaries.calorieTargetAverage)} kcal
          </p>
        </div>
      </div>

      {loading ? (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-10 text-center text-sm text-zinc-500">
          Carregando gráficos...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ChartPanel
            title="Evolução corporal"
            description="Alterne entre peso e circunferências registradas."
          >
            <label className="block">
              <span className="sr-only">Métrica corporal</span>
              <select
                value={bodyMetricKey}
                onChange={(event) => setBodyMetricKey(event.target.value)}
                className="bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs"
              >
                {bodyMetrics.map((metric) => (
                  <option key={metric.key} value={metric.key}>{metric.label}</option>
                ))}
              </select>
            </label>
            {hasBodyData ? (
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={series} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
                  <CartesianGrid stroke="#27272a" strokeDasharray="3 3" />
                  <XAxis dataKey="label" stroke="#71717a" tick={{ fontSize: 11 }} />
                  <YAxis
                    stroke="#71717a"
                    tick={{ fontSize: 11 }}
                    width={48}
                    domain={['auto', 'auto']}
                  />
                  <Tooltip
                    contentStyle={{ background: '#18181b', border: '1px solid #3f3f46', borderRadius: 8 }}
                    formatter={(value) => [`${Number(value).toFixed(1)} ${bodyMetric.unit}`, bodyMetric.label]}
                    labelFormatter={(_, payload) => payload?.[0]?.payload.date || ''}
                  />
                  <Line
                    type="monotone"
                    dataKey={bodyMetricKey}
                    name={bodyMetric.label}
                    stroke={bodyMetric.color}
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                    activeDot={{ r: 6 }}
                    connectNulls
                    isAnimationActive
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart>Registre peso ou circunferências para ver a tendência.</EmptyChart>
            )}
          </ChartPanel>

          <ChartPanel
            title="Consumo de água"
            description="Litros registrados por dia comparados à sua meta."
          >
            {hasWaterData ? (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={series} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
                  <CartesianGrid stroke="#27272a" strokeDasharray="3 3" />
                  <XAxis dataKey="label" stroke="#71717a" tick={{ fontSize: 11 }} />
                  <YAxis stroke="#71717a" tick={{ fontSize: 11 }} width={42} unit="L" />
                  <Tooltip
                    contentStyle={{ background: '#18181b', border: '1px solid #3f3f46', borderRadius: 8 }}
                    formatter={(value) => [`${Number(value).toFixed(2)} L`]}
                    labelFormatter={(_, payload) => payload?.[0]?.payload.date || ''}
                  />
                  <Legend />
                  <Bar dataKey="waterLiters" name="Consumido" fill="#22d3ee" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="waterGoalLiters" name="Meta" fill="#155e75" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart>Adicione registros de água para comparar o consumo com sua meta.</EmptyChart>
            )}
          </ChartPanel>

          <ChartPanel
            title="Calorias por dia"
            description="Consumo registrado e meta vigente em cada data."
          >
            {hasCalorieData ? (
              <ResponsiveContainer width="100%" height={260}>
                <ComposedChart data={series} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
                  <CartesianGrid stroke="#27272a" strokeDasharray="3 3" />
                  <XAxis dataKey="label" stroke="#71717a" tick={{ fontSize: 11 }} />
                  <YAxis stroke="#71717a" tick={{ fontSize: 11 }} width={48} />
                  <Tooltip
                    contentStyle={{ background: '#18181b', border: '1px solid #3f3f46', borderRadius: 8 }}
                    formatter={(value, name) => [`${Math.round(Number(value))} kcal`, name]}
                    labelFormatter={(_, payload) => payload?.[0]?.payload.date || ''}
                  />
                  <Legend />
                  <Bar dataKey="calories" name="Consumido" fill="#34d399" radius={[4, 4, 0, 0]} />
                  <Line
                    dataKey="calorieTarget"
                    name="Meta"
                    stroke="#fbbf24"
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                  />
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart>Registre refeições para ver o consumo de calorias.</EmptyChart>
            )}
          </ChartPanel>

          <ChartPanel
            title="Média de macronutrientes"
            description="Média por dia com refeições registradas, comparada à meta."
          >
            {hasCalorieData ? (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={macroSummary} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
                  <CartesianGrid stroke="#27272a" strokeDasharray="3 3" />
                  <XAxis dataKey="name" stroke="#71717a" tick={{ fontSize: 11 }} />
                  <YAxis stroke="#71717a" tick={{ fontSize: 11 }} width={42} unit="g" />
                  <Tooltip
                    contentStyle={{ background: '#18181b', border: '1px solid #3f3f46', borderRadius: 8 }}
                    formatter={(value) => [`${Number(value).toFixed(1)} g`]}
                  />
                  <Legend />
                  <Bar dataKey="consumed" name="Consumido" fill="#a78bfa" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="target" name="Meta" fill="#4c1d95" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart>Registre refeições para comparar seus macros com as metas.</EmptyChart>
            )}
          </ChartPanel>
        </div>
      )}
    </div>
  )
}
