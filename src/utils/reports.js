import { bodyMetricFields } from './bodyMetrics.js'
import { buildDashboardSeries } from './dashboardMetrics.js'
import { buildWeeklyTrainingSeries, summarizeTrainingPeriod } from './trainingAnalytics.js'
import { muscleGroups } from './training.js'

export const reportSections = [
  { key: 'training', label: 'Treino' },
  { key: 'body', label: 'Medidas corporais' },
  { key: 'nutrition', label: 'Nutrição' },
  { key: 'hydration', label: 'Hidratação' },
]

const muscleLabels = Object.fromEntries(muscleGroups.map(({ key, label }) => [key, label]))

export function listDates(startDate, endDate) {
  const dates = []
  const [year, month, day] = startDate.split('-').map(Number)
  for (let offset = 0; ; offset += 1) {
    const date = new Date(Date.UTC(year, month - 1, day + offset)).toISOString().slice(0, 10)
    if (date > endDate) return dates
    dates.push(date)
  }
}

function round(value, digits = 1) {
  if (value == null || !Number.isFinite(Number(value))) return null
  return Number(Number(value).toFixed(digits))
}

function average(values) {
  const valid = values.filter((value) => value != null && Number.isFinite(value))
  if (!valid.length) return null
  return valid.reduce((sum, value) => sum + value, 0) / valid.length
}

// Monta o relatório a partir dos dados de fetchPeriodData. O resultado é um
// objeto simples (serializável em JSON) com resumo e linhas por seção.
export function buildReport(data, { sections = reportSections.map(({ key }) => key), generatedAt = new Date().toISOString() } = {}) {
  const { startDate, endDate } = data
  const dates = listDates(startDate, endDate)
  const series = buildDashboardSeries({
    dates,
    logs: data.logs,
    waterLogs: data.waterLogs,
    measurements: data.measurements,
    goals: data.goals,
    waterGoalMl: data.waterGoalMl,
  })
  const report = {
    period: { startDate, endDate, days: dates.length },
    generatedAt,
    sections,
  }

  if (sections.includes('nutrition')) {
    const loggedDays = series.filter((day) => day.calories > 0)
    const daysWithCalorieTarget = loggedDays.filter((day) => day.calorieTarget)
    const daysWithProteinTarget = loggedDays.filter((day) => day.proteinTarget)
    report.nutrition = {
      loggedDays: loggedDays.length,
      averageCalories: round(average(loggedDays.map((day) => day.calories)), 0),
      averageCalorieTarget: round(average(loggedDays.map((day) => day.calorieTarget)), 0),
      averageProtein: round(average(loggedDays.map((day) => day.protein))),
      averageCarbs: round(average(loggedDays.map((day) => day.carbs))),
      averageFat: round(average(loggedDays.map((day) => day.fat))),
      averageProteinPerKg: round(average(loggedDays.map((day) => day.proteinPerKg)), 2),
      // Dias em que as calorias ficaram a até 10% da meta.
      caloriesOnTargetDays: daysWithCalorieTarget.filter(
        (day) => Math.abs(day.calories - day.calorieTarget) <= day.calorieTarget * 0.1
      ).length,
      daysWithCalorieTarget: daysWithCalorieTarget.length,
      proteinHitDays: daysWithProteinTarget.filter((day) => day.protein >= day.proteinTarget * 0.95).length,
      daysWithProteinTarget: daysWithProteinTarget.length,
      daily: loggedDays.map((day) => ({
        date: day.date,
        calories: round(day.calories, 0),
        calorieTarget: day.calorieTarget,
        protein: round(day.protein),
        proteinTarget: day.proteinTarget,
        proteinPerKg: day.proteinPerKg,
        carbs: round(day.carbs),
        fat: round(day.fat),
      })),
    }
  }

  if (sections.includes('hydration')) {
    const waterDays = series.filter((day) => day.waterLiters > 0)
    report.hydration = {
      goalLiters: round(data.waterGoalMl / 1000, 2),
      averageLiters: round(average(series.map((day) => day.waterLiters)), 2),
      loggedDays: waterDays.length,
      goalHitDays: series.filter((day) => day.waterLiters >= day.waterGoalLiters).length,
      daily: waterDays.map((day) => ({ date: day.date, liters: round(day.waterLiters, 2), goalLiters: day.waterGoalLiters })),
    }
  }

  if (sections.includes('body')) {
    const measurements = data.measurements.filter(
      (entry) => entry.recorded_at >= startDate && entry.recorded_at <= endDate
    )
    report.body = {
      entries: measurements.map((entry) => ({
        date: entry.recorded_at,
        ...Object.fromEntries(
          bodyMetricFields.map(({ column, seriesKey }) => [
            seriesKey,
            entry[column] == null ? null : Number(entry[column]),
          ])
        ),
      })),
      changes: bodyMetricFields
        .map(({ column, label, unit }) => {
          const values = measurements.filter((entry) => entry[column] != null)
          if (!values.length) return null
          const first = Number(values[0][column])
          const last = Number(values[values.length - 1][column])
          return {
            label,
            unit,
            first,
            last,
            change: values.length > 1 ? round(last - first) : null,
            firstDate: values[0].recorded_at,
            lastDate: values[values.length - 1].recorded_at,
          }
        })
        .filter(Boolean),
    }
  }

  if (sections.includes('training')) {
    const muscleTargets = data.trainingGoals?.muscle_set_targets || {}
    const summary = summarizeTrainingPeriod({
      entries: data.trainingEntries,
      cardioEntries: data.cardioEntries,
      startDate,
      endDate,
      muscleTargets,
    })
    report.training = {
      ...summary,
      weeks: round(summary.weeks),
      weekly: buildWeeklyTrainingSeries({
        entries: data.trainingEntries,
        cardioEntries: data.cardioEntries,
        startDate,
        endDate,
      }),
      muscles: summary.muscles.filter((muscle) => muscle.totalSets > 0 || muscle.target > 0),
      cardio: data.cardioEntries
        .filter((entry) => entry.performed_at >= startDate && entry.performed_at <= endDate)
        .map((entry) => ({
          date: entry.performed_at,
          activity: entry.activity_name,
          minutes: Number(entry.duration_minutes),
        })),
    }
  }

  return report
}

// Tabelas do relatório: a mesma definição serve para a pré-visualização, o PDF
// (impressão) e o CSV. `type` controla a formatação de cada coluna.
export function buildReportTables(report) {
  const tables = []

  if (report.training) {
    const { training } = report
    tables.push(
      {
        id: 'training-weekly',
        section: 'training',
        title: 'Treino por semana',
        columns: [
          { key: 'weekStart', label: 'Semana (início)', type: 'date' },
          { key: 'trainingDays', label: 'Dias treinados', type: 'int' },
          { key: 'sets', label: 'Séries', type: 'int' },
          { key: 'volumeKg', label: 'Volume (kg)', type: 'int' },
          { key: 'cardioSessions', label: 'Sessões de cardio', type: 'int' },
          { key: 'cardioMinutes', label: 'Cardio (min)', type: 'int' },
        ],
        rows: training.weekly,
      },
      {
        id: 'training-muscles',
        section: 'training',
        title: 'Volume por grupo muscular',
        columns: [
          { key: 'label', label: 'Grupo muscular' },
          { key: 'totalSets', label: 'Séries no período', type: 'int' },
          { key: 'weeklySets', label: 'Séries por semana', type: 'dec1' },
          { key: 'target', label: 'Meta semanal', type: 'int' },
          { key: 'targetPercent', label: '% da meta', type: 'percent' },
        ],
        rows: training.muscles.map((muscle) => ({
          ...muscle,
          targetPercent: muscle.targetRatio == null ? null : Math.round(muscle.targetRatio * 100),
        })),
      },
      {
        id: 'training-exercises',
        section: 'training',
        title: 'Exercícios',
        columns: [
          { key: 'name', label: 'Exercício' },
          { key: 'muscle', label: 'Grupo' },
          { key: 'sessions', label: 'Sessões', type: 'int' },
          { key: 'sets', label: 'Séries', type: 'int' },
          { key: 'volumeKg', label: 'Volume (kg)', type: 'int' },
          { key: 'bestWeight', label: 'Maior carga (kg)', type: 'dec1' },
          { key: 'bestOneRepMax', label: 'Melhor 1RM est. (kg)', type: 'dec1' },
          { key: 'oneRepMaxChangePercent', label: 'Variação 1RM (%)', type: 'signed' },
        ],
        rows: training.exercises.map((exercise) => ({
          ...exercise,
          muscle: muscleLabels[exercise.muscleGroup] || exercise.muscleGroup,
        })),
      },
      {
        id: 'training-records',
        section: 'training',
        title: 'Recordes (1RM estimado)',
        columns: [
          { key: 'date', label: 'Data', type: 'date' },
          { key: 'exerciseName', label: 'Exercício' },
          { key: 'reps', label: 'Repetições', type: 'int' },
          { key: 'weightKg', label: 'Carga (kg)', type: 'dec1' },
          { key: 'oneRepMax', label: '1RM est. (kg)', type: 'dec1' },
          { key: 'previousBest', label: 'Recorde anterior (kg)', type: 'dec1' },
          { key: 'gain', label: 'Ganho (kg)', type: 'signed' },
        ],
        rows: training.records,
      },
      {
        id: 'training-cardio',
        section: 'training',
        title: 'Cardio',
        columns: [
          { key: 'date', label: 'Data', type: 'date' },
          { key: 'activity', label: 'Atividade' },
          { key: 'minutes', label: 'Duração (min)', type: 'int' },
        ],
        rows: training.cardio,
      }
    )
  }

  if (report.body) {
    tables.push(
      {
        id: 'body-changes',
        section: 'body',
        title: 'Variação das medidas',
        columns: [
          { key: 'label', label: 'Medida' },
          { key: 'unit', label: 'Unidade' },
          { key: 'firstDate', label: 'Primeiro registro', type: 'date' },
          { key: 'first', label: 'Valor inicial', type: 'dec1' },
          { key: 'lastDate', label: 'Último registro', type: 'date' },
          { key: 'last', label: 'Valor final', type: 'dec1' },
          { key: 'change', label: 'Variação', type: 'signed' },
        ],
        rows: report.body.changes,
      },
      {
        id: 'body-entries',
        section: 'body',
        title: 'Registros de medidas',
        columns: [
          { key: 'date', label: 'Data', type: 'date' },
          ...bodyMetricFields.map(({ seriesKey, label, unit }) => ({
            key: seriesKey,
            label: `${label} (${unit})`,
            type: 'dec1',
          })),
        ],
        rows: report.body.entries,
      }
    )
  }

  if (report.nutrition) {
    tables.push({
      id: 'nutrition-daily',
      section: 'nutrition',
      title: 'Nutrição por dia',
      columns: [
        { key: 'date', label: 'Data', type: 'date' },
        { key: 'calories', label: 'Calorias (kcal)', type: 'int' },
        { key: 'calorieTarget', label: 'Meta (kcal)', type: 'int' },
        { key: 'protein', label: 'Proteína (g)', type: 'dec1' },
        { key: 'proteinTarget', label: 'Meta proteína (g)', type: 'int' },
        { key: 'proteinPerKg', label: 'Proteína (g/kg)', type: 'dec2' },
        { key: 'carbs', label: 'Carboidratos (g)', type: 'dec1' },
        { key: 'fat', label: 'Gorduras (g)', type: 'dec1' },
      ],
      rows: report.nutrition.daily,
    })
  }

  if (report.hydration) {
    tables.push({
      id: 'hydration-daily',
      section: 'hydration',
      title: 'Água por dia',
      columns: [
        { key: 'date', label: 'Data', type: 'date' },
        { key: 'liters', label: 'Consumo (L)', type: 'dec2' },
        { key: 'goalLiters', label: 'Meta (L)', type: 'dec2' },
      ],
      rows: report.hydration.daily,
    })
  }

  return tables
}

export function formatDateBR(date) {
  if (!date) return ''
  return `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`
}

const digitsByType = { int: 0, dec1: 1, dec2: 2, percent: 0, signed: 1 }

// Formata uma célula para exibição (pt-BR, com separador de milhar).
export function formatCell(value, type) {
  if (value == null || value === '') return '—'
  if (type === 'date') return formatDateBR(value)
  if (!(type in digitsByType)) return String(value)
  const number = Number(value)
  const text = number.toLocaleString('pt-BR', {
    minimumFractionDigits: digitsByType[type],
    maximumFractionDigits: digitsByType[type],
  })
  if (type === 'percent') return `${text}%`
  if (type === 'signed' && number > 0) return `+${text}`
  return text
}

// Valor para o CSV: vírgula decimal e sem separador de milhar, que é o que o
// Excel/LibreOffice em português esperam junto com o delimitador ";".
function csvValue(value, type) {
  if (value == null || value === '') return ''
  if (type === 'date') return formatDateBR(value)
  if (type in digitsByType) return Number(value).toFixed(digitsByType[type]).replace('.', ',')
  const text = String(value)
  return /[;"\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function buildSummaryLines(report) {
  const lines = [
    `Relatório de ${formatDateBR(report.period.startDate)} a ${formatDateBR(report.period.endDate)} (${report.period.days} dias)`,
  ]
  const fmt = (value, type = 'dec1') => formatCell(value, type)

  if (report.training) {
    const { training } = report
    lines.push(
      `Treino: ${training.trainingDays} dias treinados (${fmt(training.trainingDaysPerWeek)}/semana), ${fmt(training.totalSets, 'int')} séries (${fmt(training.setsPerWeek)}/semana), volume de ${fmt(training.volumeKg, 'int')} kg.`,
      `Recordes de 1RM estimado: ${training.records.length}. Cardio: ${training.cardioSessions} sessões, ${fmt(training.cardioMinutes, 'int')} min.`
    )
  }
  if (report.body) {
    const changes = report.body.changes.filter((change) => change.change != null)
    lines.push(
      changes.length
        ? `Medidas: ${changes.map((change) => `${change.label} ${fmt(change.change, 'signed')} ${change.unit}`).join(', ')}.`
        : `Medidas: ${report.body.entries.length} registro(s), sem variação calculável.`
    )
  }
  if (report.nutrition) {
    const { nutrition } = report
    lines.push(
      nutrition.loggedDays
        ? `Nutrição: ${nutrition.loggedDays} dias registrados, média de ${fmt(nutrition.averageCalories, 'int')} kcal (meta ${fmt(nutrition.averageCalorieTarget, 'int')}), proteína ${fmt(nutrition.averageProtein)} g/dia (${fmt(nutrition.averageProteinPerKg, 'dec2')} g/kg). Calorias dentro de ±10% da meta em ${nutrition.caloriesOnTargetDays} de ${nutrition.daysWithCalorieTarget} dias; meta de proteína atingida em ${nutrition.proteinHitDays} de ${nutrition.daysWithProteinTarget} dias.`
        : 'Nutrição: nenhum dia com refeições registradas.'
    )
  }
  if (report.hydration) {
    const { hydration } = report
    lines.push(
      `Hidratação: média de ${fmt(hydration.averageLiters, 'dec2')} L/dia (meta ${fmt(hydration.goalLiters, 'dec2')} L); meta atingida em ${hydration.goalHitDays} de ${report.period.days} dias.`
    )
  }
  return lines
}

export function buildReportCsv(report) {
  const blocks = [
    ['Relatório', 'Período', `${formatDateBR(report.period.startDate)} a ${formatDateBR(report.period.endDate)}`].join(';'),
    ...buildSummaryLines(report).slice(1).map((line) => csvValue(line)),
  ]
  for (const table of buildReportTables(report)) {
    blocks.push(
      '',
      csvValue(table.title),
      table.columns.map((column) => csvValue(column.label)).join(';'),
      ...table.rows.map((row) =>
        table.columns.map((column) => csvValue(row[column.key], column.type)).join(';')
      )
    )
  }
  // BOM para o Excel reconhecer UTF-8 (acentos).
  return `\uFEFF${blocks.join('\r\n')}\r\n`
}

export function buildReportFileName(report, extension) {
  return `relatorio-${report.period.startDate}-a-${report.period.endDate}.${extension}`
}
