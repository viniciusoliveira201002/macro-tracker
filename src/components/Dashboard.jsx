import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  Cell,
  ComposedChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Apple, Dumbbell, Ruler, Trophy } from 'lucide-react'
import { fetchPeriodData } from '../lib/periodData'
import { bodyMetricFields, circumferenceFields } from '../utils/bodyMetrics'
import { buildDashboardSeries, getDashboardDates } from '../utils/dashboardMetrics'
import { getTodayISO } from '../utils/macros'
import { muscleGroups } from '../utils/training'
import { buildWeeklyTrainingSeries, summarizeTrainingPeriod } from '../utils/trainingAnalytics'
import {
  ChartPanel,
  ChartTooltip,
  EmptyChart,
  LegendRow,
  SectionHeading,
  SegmentedControl,
  StatTile,
} from './charts/ChartKit'
import {
  axisProps,
  barRadius,
  chartColors,
  chartMargin,
  cursorProps,
  formatNumber,
  formatSigned,
  gridProps,
  lineProps,
  niceTicks,
} from './charts/chartTheme'

const rangeOptions = [
  { value: 7, label: '7 dias' },
  { value: 30, label: '30 dias' },
  { value: 90, label: '90 dias' },
  { value: 180, label: '180 dias' },
]

// Faixas de referência gerais para hipertrofia (não são prescrições).
const HYPERTROPHY_SETS_RANGE = [10, 20]
const PROTEIN_PER_KG_RANGE = [1.6, 2.2]

const weeklyMetrics = [
  { value: 'sets', label: 'Séries', unit: 'séries', digits: 0 },
  { value: 'volumeKg', label: 'Volume', unit: 'kg', digits: 0 },
  { value: 'trainingDays', label: 'Dias treinados', unit: 'dias', digits: 0 },
  { value: 'cardioMinutes', label: 'Cardio', unit: 'min', digits: 0 },
]

function formatDate(date) {
  return new Date(`${date}T12:00:00`).toLocaleDateString('pt-BR')
}

// Marca da meta nos gráficos de barras horizontais: um traço vertical.
function TargetTick({ cx, cy, payload }) {
  if (!payload?.target || cx == null) return null
  return (
    <line
      x1={cx}
      x2={cx}
      y1={cy - 9}
      y2={cy + 9}
      stroke={chartColors.reference}
      strokeWidth={2}
      strokeLinecap="round"
    />
  )
}

function TargetBarChart({ data, unit, digits = 0, band, valueLabel, height }) {
  const maxValue = Math.max(
    ...data.map((item) => Math.max(item.value, item.target || 0)),
    band ? band[1] : 0,
    1
  )
  const ticks = niceTicks(maxValue)
  return (
    <ResponsiveContainer width="100%" height={height || Math.max(160, data.length * 30 + 40)}>
      <ComposedChart data={data} layout="vertical" margin={{ ...chartMargin, left: 8 }}>
        <CartesianGrid {...gridProps} horizontal={false} vertical />
        <XAxis
          type="number"
          {...axisProps}
          ticks={ticks}
          domain={[0, ticks.at(-1)]}
          tickFormatter={(value) => formatNumber(value)}
        />
        <YAxis type="category" dataKey="label" {...axisProps} width={120} interval={0} />
        {band && (
          <ReferenceArea x1={band[0]} x2={band[1]} fill={chartColors.referenceBand} ifOverflow="extendDomain" />
        )}
        <Tooltip
          cursor={cursorProps}
          content={
            <ChartTooltip
              rows={(datum) => [
                { label: valueLabel, value: `${formatNumber(datum.value, digits)} ${unit}`, color: chartColors.primary },
                ...(datum.target
                  ? [
                      { label: 'Meta', value: `${formatNumber(datum.target, digits)} ${unit}`, color: chartColors.reference },
                      { label: 'Atingido', value: `${Math.round((datum.value / datum.target) * 100)}%` },
                    ]
                  : []),
              ]}
            />
          }
        />
        <Bar dataKey="value" fill={chartColors.primary} radius={[0, 4, 4, 0]} barSize={14} isAnimationActive={false} />
        <Scatter dataKey="target" shape={<TargetTick />} isAnimationActive={false} />
      </ComposedChart>
    </ResponsiveContainer>
  )
}

function DivergingBarChart({ data, unit, digits = 1 }) {
  const half = niceTicks(Math.max(...data.map((item) => Math.abs(item.value)), 0.5), 2)
  const ticks = [...half.slice(1).reverse().map((tick) => -tick), ...half]
  const extent = half.at(-1)
  return (
    <ResponsiveContainer width="100%" height={Math.max(150, data.length * 30 + 40)}>
      <BarChart data={data} layout="vertical" margin={{ ...chartMargin, left: 8 }}>
        <CartesianGrid {...gridProps} horizontal={false} vertical />
        <XAxis
          type="number"
          {...axisProps}
          ticks={ticks}
          domain={[-extent, extent]}
          tickFormatter={(value) => formatNumber(value, Number.isInteger(value) ? 0 : 1)}
        />
        <YAxis type="category" dataKey="label" {...axisProps} width={150} interval={0} />
        <ReferenceLine x={0} stroke={chartColors.axis} />
        <Tooltip
          cursor={cursorProps}
          content={
            <ChartTooltip
              rows={(datum) => [
                { label: 'Variação', value: formatSigned(datum.value, digits, unit) },
                ...(datum.detail ? [{ label: datum.detailLabel, value: datum.detail }] : []),
              ]}
            />
          }
        />
        <Bar dataKey="value" barSize={14} isAnimationActive={false}>
          {data.map((item) => (
            <Cell
              key={item.label}
              fill={item.value >= 0 ? chartColors.increase : chartColors.decrease}
              radius={item.value >= 0 ? [0, 4, 4, 0] : [4, 0, 0, 4]}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export default function Dashboard() {
  const [rangeDays, setRangeDays] = useState(30)
  const [bodyMetricKey, setBodyMetricKey] = useState('weightKg')
  const [weeklyMetricKey, setWeeklyMetricKey] = useState('sets')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const endDate = getTodayISO()
    const startDate = getDashboardDates(rangeDays, endDate)[0]

    fetchPeriodData(startDate, endDate)
      .then((result) => {
        if (!active) return
        setData(result)
        setError('')
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [rangeDays])

  const series = useMemo(() => {
    if (!data) return []
    return buildDashboardSeries({
      dates: getDashboardDates(rangeDays, data.endDate),
      logs: data.logs,
      waterLogs: data.waterLogs,
      measurements: data.measurements,
      goals: data.goals,
      waterGoalMl: data.waterGoalMl,
    })
  }, [data, rangeDays])

  const training = useMemo(() => {
    if (!data) return null
    const muscleTargets = data.trainingGoals?.muscle_set_targets || {}
    return {
      weekly: buildWeeklyTrainingSeries({
        entries: data.trainingEntries,
        cardioEntries: data.cardioEntries,
        startDate: data.startDate,
        endDate: data.endDate,
      }),
      summary: summarizeTrainingPeriod({
        entries: data.trainingEntries,
        cardioEntries: data.cardioEntries,
        startDate: data.startDate,
        endDate: data.endDate,
        muscleTargets,
      }),
      // Soma só as metas dos grupos; as de subgrupo já estão contidas neles.
      weeklySetTarget: muscleGroups.reduce(
        (total, { key }) => total + Number(muscleTargets[key] || 0),
        0
      ),
      cardioMinutesTarget: Number(data.trainingGoals?.cardio_minutes_target || 0),
    }
  }, [data])

  const nutrition = useMemo(() => {
    const loggedDays = series.filter((day) => day.calories > 0)
    const count = loggedDays.length || 1
    const average = (key) => loggedDays.reduce((sum, day) => sum + (day[key] || 0), 0) / count
    const proteinPerKgDays = loggedDays.filter((day) => day.proteinPerKg != null)
    return {
      loggedDays: loggedDays.length,
      calories: average('calories'),
      calorieTarget: average('calorieTarget'),
      proteinPerKg: proteinPerKgDays.length
        ? proteinPerKgDays.reduce((sum, day) => sum + day.proteinPerKg, 0) / proteinPerKgDays.length
        : null,
      waterAverage: series.reduce((sum, day) => sum + day.waterLiters, 0) / (series.length || 1),
      macros: [
        { label: 'Proteína', value: average('protein'), target: average('proteinTarget') },
        { label: 'Carboidrato', value: average('carbs'), target: average('carbsTarget') },
        { label: 'Gordura', value: average('fat'), target: average('fatTarget') },
      ],
    }
  }, [series])

  const body = useMemo(() => {
    if (!data) return { changes: [], weight: null, weightChange: null }
    const periodMeasurements = data.measurements.filter(
      (entry) => entry.recorded_at >= data.startDate && entry.recorded_at <= data.endDate
    )
    const changeFor = (column) => {
      const values = periodMeasurements.filter((entry) => entry[column] != null)
      if (values.length < 2) return null
      return {
        first: Number(values[0][column]),
        last: Number(values[values.length - 1][column]),
      }
    }
    const weightChange = changeFor('weight_kg')
    const latestWeight = data.measurements.at(-1)?.weight_kg
    return {
      weight: latestWeight == null ? null : Number(latestWeight),
      weightChange: weightChange ? weightChange.last - weightChange.first : null,
      changes: circumferenceFields
        .map((field) => {
          const change = changeFor(field.column)
          if (!change) return null
          return {
            label: field.label,
            value: Number((change.last - change.first).toFixed(1)),
            detailLabel: 'De → para',
            detail: `${formatNumber(change.first, 1)} → ${formatNumber(change.last, 1)} cm`,
          }
        })
        .filter(Boolean),
    }
  }, [data])

  const bodyMetric = bodyMetricFields.find((metric) => metric.seriesKey === bodyMetricKey)
  const weeklyMetric = weeklyMetrics.find((metric) => metric.value === weeklyMetricKey)
  const weeklyReference =
    weeklyMetricKey === 'sets'
      ? training?.weeklySetTarget
      : weeklyMetricKey === 'cardioMinutes'
        ? training?.cardioMinutesTarget
        : 0

  const hasBodyData = series.some((day) => day[bodyMetricKey] != null)
  const hasWaterData = series.some((day) => day.waterLiters > 0)
  const hasCalorieData = series.some((day) => day.calories > 0)
  const hasProteinPerKg = series.some((day) => day.proteinPerKg != null)
  const hasTrainingData = training?.weekly.some((week) => week[weeklyMetricKey] > 0)
  const muscleData = (training?.summary.muscles || [])
    .filter((muscle) => muscle.totalSets > 0 || muscle.target > 0)
    .map((muscle) => ({ label: muscle.label, value: muscle.weeklySets, target: muscle.target }))
  const exerciseChanges = (training?.summary.exercises || [])
    .filter((exercise) => exercise.oneRepMaxChangePercent != null)
    .slice(0, 8)
    .map((exercise) => ({
      label: exercise.name.length > 24 ? `${exercise.name.slice(0, 23)}…` : exercise.name,
      value: exercise.oneRepMaxChangePercent,
      detailLabel: '1RM estimado',
      detail: `${formatNumber(exercise.firstOneRepMax, 1)} → ${formatNumber(exercise.lastOneRepMax, 1)} kg`,
    }))
  const records = training?.summary.records || []
  const proteinMax = Math.max(3, ...series.map((day) => day.proteinPerKg || 0))
  const proteinTicks = Array.from({ length: Math.ceil(proteinMax * 2) + 1 }, (_, index) => index / 2)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Visão geral</h1>
          <p className="text-sm text-zinc-400 mt-1">Treino, corpo e nutrição no período selecionado.</p>
        </div>
        <SegmentedControl
          label="Período"
          options={rangeOptions}
          value={rangeDays}
          onChange={(days) => {
            if (days === rangeDays) return
            setLoading(true)
            setRangeDays(days)
          }}
        />
      </div>

      {error && <p role="alert" className="bg-rose-950/60 border border-rose-900 rounded-lg p-3 text-sm text-rose-300">{error}</p>}

      {loading || !training ? (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-10 text-center text-sm text-zinc-500">
          Carregando gráficos...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatTile
              label="Treinos por semana"
              value={formatNumber(training.summary.trainingDaysPerWeek, 1)}
              detail={`${formatNumber(training.summary.setsPerWeek, 1)} séries/semana`}
            />
            <StatTile
              label="Peso atual"
              value={body.weight == null ? '—' : `${formatNumber(body.weight, 1)} kg`}
              detail={
                body.weightChange == null
                  ? 'sem variação no período'
                  : `${formatSigned(body.weightChange, 1, 'kg')} no período`
              }
            />
            <StatTile
              label="Proteína média"
              value={nutrition.proteinPerKg == null ? '—' : `${formatNumber(nutrition.proteinPerKg, 1)} g/kg`}
              detail="referência: 1,6–2,2 g/kg"
            />
            <StatTile
              label="Calorias médias"
              value={nutrition.loggedDays ? `${formatNumber(nutrition.calories)} kcal` : '—'}
              detail={
                nutrition.calorieTarget
                  ? `${Math.round((nutrition.calories / nutrition.calorieTarget) * 100)}% da meta (${formatNumber(nutrition.calorieTarget)} kcal)`
                  : `${nutrition.loggedDays} dias registrados`
              }
            />
          </div>

          <SectionHeading icon={Dumbbell} title="Treino" description="Volume, frequência e progressão de carga." />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ChartPanel
              className="lg:col-span-2"
              title="Evolução semanal"
              description="Totais por semana (segunda a domingo); semanas parciais nas pontas do período."
              actions={
                <SegmentedControl
                  label="Métrica semanal"
                  options={weeklyMetrics}
                  value={weeklyMetricKey}
                  onChange={setWeeklyMetricKey}
                />
              }
            >
              {hasTrainingData ? (
                <>
                  {weeklyReference > 0 && (
                    <LegendRow
                      items={[
                        { label: weeklyMetric.label, color: chartColors.primary },
                        { label: 'Meta semanal', color: chartColors.reference, dashed: true },
                      ]}
                    />
                  )}
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={training.weekly} margin={chartMargin}>
                      <CartesianGrid {...gridProps} />
                      <XAxis dataKey="label" {...axisProps} />
                      <YAxis
                        {...axisProps}
                        width={52}
                        allowDecimals={false}
                        tickFormatter={(value) =>
                          weeklyMetricKey === 'volumeKg' && value >= 1000
                            ? `${formatNumber(value / 1000, 1)} t`
                            : formatNumber(value)
                        }
                      />
                      {weeklyReference > 0 && (
                        <ReferenceLine
                          y={weeklyReference}
                          stroke={chartColors.reference}
                          strokeDasharray="4 4"
                          ifOverflow="extendDomain"
                        />
                      )}
                      <Tooltip
                        cursor={cursorProps}
                        content={
                          <ChartTooltip
                            title={(week) => `Semana de ${formatDate(week.weekStart)}`}
                            rows={(week) => [
                              { label: 'Séries', value: formatNumber(week.sets), color: weeklyMetricKey === 'sets' ? chartColors.primary : undefined },
                              { label: 'Volume', value: `${formatNumber(week.volumeKg)} kg`, color: weeklyMetricKey === 'volumeKg' ? chartColors.primary : undefined },
                              { label: 'Dias treinados', value: formatNumber(week.trainingDays), color: weeklyMetricKey === 'trainingDays' ? chartColors.primary : undefined },
                              { label: 'Cardio', value: `${formatNumber(week.cardioMinutes)} min`, color: weeklyMetricKey === 'cardioMinutes' ? chartColors.primary : undefined },
                            ]}
                          />
                        }
                      />
                      <Bar
                        dataKey={weeklyMetricKey}
                        name={weeklyMetric.label}
                        fill={chartColors.primary}
                        radius={barRadius}
                        maxBarSize={48}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </>
              ) : (
                <EmptyChart height={240}>Nenhum registro de {weeklyMetric.label.toLowerCase()} no período.</EmptyChart>
              )}
            </ChartPanel>

            <ChartPanel
              title="Séries semanais por grupo muscular"
              description="Média de séries por semana no período. Faixa cinza: 10–20 séries, referência geral para hipertrofia; traço: sua meta."
            >
              {muscleData.length ? (
                <TargetBarChart
                  data={muscleData}
                  unit="séries/sem"
                  digits={1}
                  band={HYPERTROPHY_SETS_RANGE}
                  valueLabel="Média semanal"
                />
              ) : (
                <EmptyChart>Registre exercícios para ver a distribuição de volume.</EmptyChart>
              )}
            </ChartPanel>

            <ChartPanel
              title="Progressão por exercício"
              description="Variação do 1RM estimado entre a primeira e a última sessão do período (exercícios com 2+ sessões)."
            >
              {exerciseChanges.length ? (
                <DivergingBarChart data={exerciseChanges} unit="%" />
              ) : (
                <EmptyChart>Faça ao menos duas sessões do mesmo exercício no período.</EmptyChart>
              )}
            </ChartPanel>

            <ChartPanel
              className="lg:col-span-2"
              title="Recordes no período"
              description="Sessões que superaram o melhor 1RM estimado anterior do exercício (Epley)."
            >
              {records.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-sm">
                    <thead className="text-xs text-zinc-500">
                      <tr>
                        <th className="text-left font-medium py-2">Data</th>
                        <th className="text-left font-medium py-2">Exercício</th>
                        <th className="text-right font-medium py-2">Melhor série</th>
                        <th className="text-right font-medium py-2">1RM estimado</th>
                        <th className="text-right font-medium py-2">Ganho</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800 tabular-nums">
                      {records.slice(0, 10).map((record) => (
                        <tr key={record.id}>
                          <td className="py-2 text-zinc-400">{formatDate(record.date)}</td>
                          <td className="py-2">
                            <span className="inline-flex items-center gap-1.5">
                              <Trophy className="w-3.5 h-3.5 text-amber-400" aria-hidden />
                              {record.exerciseName}
                            </span>
                          </td>
                          <td className="py-2 text-right text-zinc-400">
                            {record.reps} × {formatNumber(record.weightKg, 1)} kg
                          </td>
                          <td className="py-2 text-right">{formatNumber(record.oneRepMax, 1)} kg</td>
                          <td className="py-2 text-right text-emerald-400">{formatSigned(record.gain, 1, 'kg')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {records.length > 10 && (
                    <p className="text-xs text-zinc-500 mt-2">
                      Mais {records.length - 10} recordes; veja todos na aba Relatórios.
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-sm text-zinc-500">Nenhum recorde novo no período.</p>
              )}
            </ChartPanel>
          </div>

          <SectionHeading icon={Ruler} title="Corpo" description="Peso e circunferências registrados na aba Medidas." />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ChartPanel
              title="Evolução corporal"
              description="Valores registrados em cada data."
              actions={
                <label>
                  <span className="sr-only">Métrica corporal</span>
                  <select
                    value={bodyMetricKey}
                    onChange={(event) => setBodyMetricKey(event.target.value)}
                    className="bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs"
                  >
                    {bodyMetricFields.map((metric) => (
                      <option key={metric.seriesKey} value={metric.seriesKey}>{metric.label}</option>
                    ))}
                  </select>
                </label>
              }
            >
              {hasBodyData ? (
                <ResponsiveContainer width="100%" height={240}>
                  <LineChart data={series} margin={chartMargin}>
                    <CartesianGrid {...gridProps} />
                    <XAxis dataKey="label" {...axisProps} minTickGap={16} />
                    <YAxis
                      {...axisProps}
                      width={48}
                      domain={['auto', 'auto']}
                      tickFormatter={(value) => formatNumber(value, 1)}
                    />
                    <Tooltip
                      content={
                        <ChartTooltip
                          title={(day) => formatDate(day.date)}
                          rows={(day) => [
                            {
                              label: bodyMetric.label,
                              value: `${formatNumber(day[bodyMetricKey], 1)} ${bodyMetric.unit}`,
                              color: chartColors.primary,
                            },
                          ]}
                        />
                      }
                    />
                    <Line
                      type="monotone"
                      dataKey={bodyMetricKey}
                      name={bodyMetric.label}
                      stroke={chartColors.primary}
                      connectNulls
                      {...lineProps}
                    />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <EmptyChart height={240}>Sem registros de {bodyMetric.label.toLowerCase()} no período.</EmptyChart>
              )}
            </ChartPanel>

            <ChartPanel
              title="Variação das circunferências"
              description="Diferença entre o primeiro e o último registro do período, em cm."
            >
              {body.changes.length ? (
                <>
                  <LegendRow
                    items={[
                      { label: 'Aumentou', color: chartColors.increase },
                      { label: 'Diminuiu', color: chartColors.decrease },
                    ]}
                  />
                  <DivergingBarChart data={body.changes} unit="cm" />
                </>
              ) : (
                <EmptyChart height={240}>São necessários ao menos dois registros de uma medida no período.</EmptyChart>
              )}
            </ChartPanel>
          </div>

          <SectionHeading icon={Apple} title="Nutrição e hidratação" description="Dias com refeições registradas; metas vigentes em cada data." />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ChartPanel title="Calorias por dia" description="Consumo registrado e meta vigente.">
              {hasCalorieData ? (
                <>
                  <LegendRow
                    items={[
                      { label: 'Consumido', color: chartColors.primary },
                      { label: 'Meta', color: chartColors.reference, dashed: true },
                    ]}
                  />
                  <ResponsiveContainer width="100%" height={240}>
                    <ComposedChart data={series} margin={chartMargin}>
                      <CartesianGrid {...gridProps} />
                      <XAxis dataKey="label" {...axisProps} minTickGap={16} />
                      <YAxis {...axisProps} width={48} tickFormatter={(value) => formatNumber(value)} />
                      <Tooltip
                        cursor={cursorProps}
                        content={
                          <ChartTooltip
                            title={(day) => formatDate(day.date)}
                            rows={(day) => [
                              { label: 'Consumido', value: `${formatNumber(day.calories)} kcal`, color: chartColors.primary },
                              { label: 'Meta', value: day.calorieTarget ? `${formatNumber(day.calorieTarget)} kcal` : '—', color: chartColors.reference },
                            ]}
                          />
                        }
                      />
                      <Bar dataKey="calories" fill={chartColors.primary} radius={barRadius} maxBarSize={28} isAnimationActive={false} />
                      <Line
                        type="stepAfter"
                        dataKey="calorieTarget"
                        stroke={chartColors.reference}
                        strokeWidth={2}
                        strokeDasharray="4 4"
                        dot={false}
                        activeDot={false}
                        connectNulls
                        isAnimationActive={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </>
              ) : (
                <EmptyChart height={240}>Registre refeições para ver o consumo de calorias.</EmptyChart>
              )}
            </ChartPanel>

            <ChartPanel
              title="Proteína por kg de peso"
              description="Proteína do dia dividida pelo peso vigente. Faixa cinza: 1,6–2,2 g/kg, referência geral para hipertrofia."
            >
              {hasProteinPerKg ? (
                <ResponsiveContainer width="100%" height={240}>
                  <LineChart data={series} margin={chartMargin}>
                    <CartesianGrid {...gridProps} />
                    <XAxis dataKey="label" {...axisProps} minTickGap={16} />
                    <YAxis
                      {...axisProps}
                      width={40}
                      ticks={proteinTicks}
                      domain={[0, proteinTicks.at(-1)]}
                      tickFormatter={(value) => formatNumber(value, 1)}
                    />
                    <ReferenceArea
                      y1={PROTEIN_PER_KG_RANGE[0]}
                      y2={PROTEIN_PER_KG_RANGE[1]}
                      fill={chartColors.referenceBand}
                    />
                    <Tooltip
                      content={
                        <ChartTooltip
                          title={(day) => formatDate(day.date)}
                          rows={(day) => [
                            { label: 'Proteína', value: `${formatNumber(day.proteinPerKg, 2)} g/kg`, color: chartColors.primary },
                            { label: 'Total', value: `${formatNumber(day.protein)} g` },
                            { label: 'Peso vigente', value: day.currentWeightKg ? `${formatNumber(day.currentWeightKg, 1)} kg` : '—' },
                          ]}
                        />
                      }
                    />
                    <Line type="monotone" dataKey="proteinPerKg" stroke={chartColors.primary} connectNulls {...lineProps} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <EmptyChart height={240}>Registre o peso e as refeições para calcular a proteína por kg.</EmptyChart>
              )}
            </ChartPanel>

            <ChartPanel
              title="Macronutrientes: média diária"
              description="Média dos dias com refeições registradas. Traço: meta média."
            >
              {hasCalorieData ? (
                <TargetBarChart
                  data={nutrition.macros.map((macro) => ({ ...macro, value: Number(macro.value.toFixed(1)) }))}
                  unit="g"
                  digits={0}
                  valueLabel="Consumido"
                  height={160}
                />
              ) : (
                <EmptyChart height={160}>Registre refeições para comparar seus macros com as metas.</EmptyChart>
              )}
            </ChartPanel>

            <ChartPanel
              title="Consumo de água"
              description={`Litros por dia. Média: ${formatNumber(nutrition.waterAverage, 2)} L/dia.`}
            >
              {hasWaterData ? (
                <>
                  <LegendRow
                    items={[
                      { label: 'Consumido', color: chartColors.primary },
                      { label: 'Meta', color: chartColors.reference, dashed: true },
                    ]}
                  />
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={series} margin={chartMargin}>
                      <CartesianGrid {...gridProps} />
                      <XAxis dataKey="label" {...axisProps} minTickGap={16} />
                      <YAxis {...axisProps} width={40} tickFormatter={(value) => `${formatNumber(value, 1)}`} />
                      <ReferenceLine
                        y={data.waterGoalMl / 1000}
                        stroke={chartColors.reference}
                        strokeDasharray="4 4"
                        ifOverflow="extendDomain"
                      />
                      <Tooltip
                        cursor={cursorProps}
                        content={
                          <ChartTooltip
                            title={(day) => formatDate(day.date)}
                            rows={(day) => [
                              { label: 'Consumido', value: `${formatNumber(day.waterLiters, 2)} L`, color: chartColors.primary },
                              { label: 'Meta', value: `${formatNumber(day.waterGoalLiters, 2)} L`, color: chartColors.reference },
                            ]}
                          />
                        }
                      />
                      <Bar dataKey="waterLiters" fill={chartColors.primary} radius={barRadius} maxBarSize={28} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </>
              ) : (
                <EmptyChart height={200}>Adicione registros de água para comparar com a meta.</EmptyChart>
              )}
            </ChartPanel>
          </div>
        </>
      )}
    </div>
  )
}
