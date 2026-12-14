import { useMemo } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { TrendingUp } from 'lucide-react'
import { buildExerciseProgression } from '../utils/training'
import ExerciseSelect from './ExerciseSelect'
import { ChartTooltip, LegendRow } from './charts/ChartKit'
import { axisProps, chartColors, chartMargin, formatNumber, gridProps, lineProps } from './charts/chartTheme'

function formatDate(dateString) {
  return new Date(`${dateString}T12:00:00`).toLocaleDateString('pt-BR')
}

function formatSets(sets) {
  return sets
    .map(({ count, reps, weight_kg }) => `${count > 1 ? `${count} × ` : ''}${reps}×${weight_kg}kg`)
    .join(' / ')
}

function formatDelta(value, unit) {
  if (!value) return `0 ${unit}`
  return `${value > 0 ? '+' : ''}${Number(value.toFixed(1))} ${unit}`
}

export default function ExerciseProgress({ exercises, exerciseId, onExerciseChange, entries, loading }) {
  const progression = useMemo(() => buildExerciseProgression(entries), [entries])
  const chartData = useMemo(
    () =>
      progression.map((session) => ({
        label: formatDate(session.performed_at).slice(0, 5),
        date: formatDate(session.performed_at),
        'Maior carga': session.topWeight,
        '1RM estimado': session.estimatedOneRepMax,
      })),
    [progression]
  )

  const first = progression[0]
  const last = progression[progression.length - 1]
  const bestWeight = progression.reduce((best, session) => Math.max(best, session.topWeight), 0)
  const bestOneRepMax = progression.reduce(
    (best, session) => Math.max(best, session.estimatedOneRepMax),
    0
  )

  return (
    <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-emerald-400" />
          <h3 className="font-semibold">Progressão de carga</h3>
        </div>
        <label className="space-y-1 min-w-[220px]">
          <span className="text-xs text-zinc-400">Exercício</span>
          <ExerciseSelect
            exercises={exercises}
            value={exerciseId}
            onChange={onExerciseChange}
            placeholder="Selecione um exercício"
          />
        </label>
      </div>

      {!exerciseId ? (
        <p className="text-sm text-zinc-500">
          Escolha um exercício do catálogo para ver a evolução de carga.
        </p>
      ) : loading ? (
        <p className="text-sm text-zinc-500">Carregando histórico...</p>
      ) : progression.length === 0 ? (
        <p className="text-sm text-zinc-500">Nenhum registro para este exercício ainda.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-3">
              <p className="text-xs text-zinc-500">Sessões</p>
              <p className="text-lg font-semibold">{progression.length}</p>
            </div>
            <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-3">
              <p className="text-xs text-zinc-500">Maior carga</p>
              <p className="text-lg font-semibold">{bestWeight} kg</p>
            </div>
            <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-3">
              <p className="text-xs text-zinc-500">Melhor 1RM estimado</p>
              <p className="text-lg font-semibold">{bestOneRepMax} kg</p>
            </div>
            <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-3">
              <p className="text-xs text-zinc-500">Desde {formatDate(first.performed_at)}</p>
              <p
                className={`text-lg font-semibold ${
                  last.topWeight - first.topWeight >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {formatDelta(last.topWeight - first.topWeight, 'kg')}
              </p>
            </div>
          </div>

          {progression.length > 1 && (
            <div className="space-y-2">
              <LegendRow
                items={[
                  { label: 'Maior carga', color: chartColors.series[0] },
                  { label: '1RM estimado', color: chartColors.series[1], dashed: true },
                ]}
              />
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={chartData} margin={chartMargin}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="label" {...axisProps} minTickGap={16} />
                  <YAxis {...axisProps} width={48} domain={['auto', 'auto']} tickFormatter={(value) => `${formatNumber(value)} kg`} />
                  <Tooltip
                    content={
                      <ChartTooltip
                        title={(datum) => datum.date}
                        rows={(datum) => [
                          { label: 'Maior carga', value: `${formatNumber(datum['Maior carga'], 1)} kg`, color: chartColors.series[0] },
                          { label: '1RM estimado', value: `${formatNumber(datum['1RM estimado'], 1)} kg`, color: chartColors.series[1] },
                        ]}
                      />
                    }
                  />
                  <Line type="monotone" dataKey="Maior carga" stroke={chartColors.series[0]} {...lineProps} />
                  <Line
                    type="monotone"
                    dataKey="1RM estimado"
                    stroke={chartColors.series[1]}
                    strokeDasharray="5 4"
                    {...lineProps}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="divide-y divide-zinc-800 border border-zinc-800 rounded-lg max-h-72 overflow-y-auto">
            {[...progression].reverse().map((session) => (
              <div key={session.id} className="px-3 py-2 text-xs flex flex-wrap justify-between gap-2">
                <span className="text-zinc-300">{formatDate(session.performed_at)}</span>
                <span className="text-zinc-400">{formatSets(session.sets)}</span>
                <span className="text-zinc-500">
                  Volume {session.volume} kg · 1RM ≈ {session.estimatedOneRepMax} kg
                </span>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-zinc-500">
            1RM estimado pela fórmula de Epley (carga × (1 + reps/30)); é uma referência, não um teste de carga máxima.
          </p>
        </>
      )}
    </section>
  )
}
