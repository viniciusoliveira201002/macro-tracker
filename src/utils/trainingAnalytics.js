import {
  estimateOneRepMax,
  getWeekBounds,
  groupTrainingEntries,
  muscleGroups,
  normalizeExerciseName,
  shiftDate,
} from './training.js'

function formatShortDate(date) {
  return `${date.slice(8)}/${date.slice(5, 7)}`
}

function exerciseKey(entry) {
  return entry.exercise_id || `name:${normalizeExerciseName(entry.exercise_name)}`
}

function setVolume(entry) {
  return Number(entry.sets_count) * Number(entry.reps) * Number(entry.weight_kg)
}

function inRange(date, startDate, endDate) {
  return date >= startDate && date <= endDate
}

// Semanas (segunda a domingo) que cobrem o período, inclusive as parciais.
export function getWeekStarts(startDate, endDate) {
  const weeks = []
  let weekStart = getWeekBounds(startDate).start
  while (weekStart <= endDate) {
    weeks.push(weekStart)
    weekStart = shiftDate(weekStart, 7)
  }
  return weeks
}

// Número de semanas do período, para converter totais em médias semanais.
export function countWeeks(startDate, endDate) {
  const [startYear, startMonth, startDay] = startDate.split('-').map(Number)
  const [endYear, endMonth, endDay] = endDate.split('-').map(Number)
  const days =
    Math.round(
      (Date.UTC(endYear, endMonth - 1, endDay) - Date.UTC(startYear, startMonth - 1, startDay)) /
        86400000
    ) + 1
  return Math.max(1, days / 7)
}

export function buildWeeklyTrainingSeries({ entries, cardioEntries = [], startDate, endDate }) {
  const weeks = new Map(
    getWeekStarts(startDate, endDate).map((weekStart) => [
      weekStart,
      {
        weekStart,
        label: formatShortDate(weekStart),
        sets: 0,
        volumeKg: 0,
        trainingDays: new Set(),
        cardioMinutes: 0,
        cardioSessions: 0,
      },
    ])
  )

  for (const entry of entries) {
    if (!inRange(entry.performed_at, startDate, endDate)) continue
    const week = weeks.get(getWeekBounds(entry.performed_at).start)
    if (!week) continue
    week.sets += Number(entry.sets_count)
    week.volumeKg += setVolume(entry)
    week.trainingDays.add(entry.performed_at)
  }

  for (const entry of cardioEntries) {
    if (!inRange(entry.performed_at, startDate, endDate)) continue
    const week = weeks.get(getWeekBounds(entry.performed_at).start)
    if (!week) continue
    week.cardioMinutes += Number(entry.duration_minutes)
    week.cardioSessions += 1
  }

  return [...weeks.values()].map((week) => ({
    ...week,
    volumeKg: Math.round(week.volumeKg),
    trainingDays: week.trainingDays.size,
  }))
}

// Séries por grupo muscular no período, convertidas em média por semana e
// comparadas à meta semanal configurada na aba Treino.
export function summarizeMuscleVolume(entries, muscleTargets = {}, weeks = 1) {
  const totals = Object.fromEntries(muscleGroups.map(({ key }) => [key, 0]))
  for (const entry of entries) {
    totals[entry.muscle_group] = (totals[entry.muscle_group] || 0) + Number(entry.sets_count)
  }

  return muscleGroups.map(({ key, label }) => {
    const weeklySets = Number((totals[key] / weeks).toFixed(1))
    const target = Number(muscleTargets[key] || 0)
    return {
      key,
      label,
      totalSets: totals[key],
      weeklySets,
      target,
      targetRatio: target > 0 ? weeklySets / target : null,
    }
  })
}

function sessionStats(session) {
  let topWeight = 0
  let topWeightReps = 0
  let bestOneRepMax = 0
  let bestSet = null
  let volume = 0
  for (const set of session.sets) {
    if (set.weight_kg > topWeight || (set.weight_kg === topWeight && set.reps > topWeightReps)) {
      topWeight = set.weight_kg
      topWeightReps = set.reps
    }
    const oneRepMax = estimateOneRepMax(set.weight_kg, set.reps)
    if (oneRepMax > bestOneRepMax) {
      bestOneRepMax = oneRepMax
      bestSet = set
    }
    volume += set.count * set.reps * set.weight_kg
  }
  return { topWeight, topWeightReps, bestOneRepMax, bestSet, volume }
}

function groupSessionsByExercise(entries) {
  const byExercise = new Map()
  for (const session of groupTrainingEntries(entries)) {
    const key = exerciseKey(session)
    const list = byExercise.get(key) || []
    list.push({ ...session, ...sessionStats(session) })
    byExercise.set(key, list)
  }
  for (const sessions of byExercise.values()) {
    sessions.sort(
      (left, right) =>
        left.performed_at.localeCompare(right.performed_at) ||
        String(left.created_at).localeCompare(String(right.created_at))
    )
  }
  return byExercise
}

// Resumo por exercício dentro do período: sessões, séries, melhores marcas e
// variação do 1RM estimado entre a primeira e a última sessão.
export function summarizeExercises(entries, startDate, endDate) {
  const periodEntries = entries.filter((entry) => inRange(entry.performed_at, startDate, endDate))
  const summaries = []

  for (const sessions of groupSessionsByExercise(periodEntries).values()) {
    const first = sessions[0]
    const last = sessions[sessions.length - 1]
    const latestName = last.exercise_name
    const oneRepMaxChange =
      sessions.length > 1 && first.bestOneRepMax > 0
        ? Number((last.bestOneRepMax - first.bestOneRepMax).toFixed(1))
        : null

    summaries.push({
      key: exerciseKey(last),
      name: latestName,
      muscleGroup: last.muscle_group,
      sessions: sessions.length,
      sets: sessions.reduce((total, session) => total + session.sets_count, 0),
      volumeKg: Math.round(sessions.reduce((total, session) => total + session.volume, 0)),
      bestWeight: Math.max(...sessions.map((session) => session.topWeight)),
      bestOneRepMax: Math.max(...sessions.map((session) => session.bestOneRepMax)),
      firstOneRepMax: first.bestOneRepMax,
      lastOneRepMax: last.bestOneRepMax,
      oneRepMaxChange,
      oneRepMaxChangePercent:
        oneRepMaxChange == null
          ? null
          : Number(((oneRepMaxChange / first.bestOneRepMax) * 100).toFixed(1)),
      lastPerformedAt: last.performed_at,
    })
  }

  return summaries.sort(
    (left, right) => right.sessions - left.sessions || left.name.localeCompare(right.name, 'pt-BR')
  )
}

// Recordes de 1RM estimado batidos dentro do período. Precisa do histórico
// anterior ao período: a primeira vez que um exercício aparece não é recorde.
export function findPersonalRecords(entries, startDate, endDate) {
  const records = []
  const history = entries.filter((entry) => entry.performed_at <= endDate)

  for (const sessions of groupSessionsByExercise(history).values()) {
    let previousBest = 0
    for (const session of sessions) {
      if (
        inRange(session.performed_at, startDate, endDate) &&
        previousBest > 0 &&
        session.bestOneRepMax > previousBest
      ) {
        records.push({
          id: session.id,
          date: session.performed_at,
          exerciseName: session.exercise_name,
          muscleGroup: session.muscle_group,
          oneRepMax: session.bestOneRepMax,
          previousBest,
          gain: Number((session.bestOneRepMax - previousBest).toFixed(1)),
          weightKg: session.bestSet?.weight_kg ?? 0,
          reps: session.bestSet?.reps ?? 0,
        })
      }
      previousBest = Math.max(previousBest, session.bestOneRepMax)
    }
  }

  return records.sort(
    (left, right) => right.date.localeCompare(left.date) || right.gain - left.gain
  )
}

export function summarizeTrainingPeriod({
  entries,
  cardioEntries = [],
  startDate,
  endDate,
  muscleTargets = {},
}) {
  const periodEntries = entries.filter((entry) => inRange(entry.performed_at, startDate, endDate))
  const periodCardio = cardioEntries.filter((entry) =>
    inRange(entry.performed_at, startDate, endDate)
  )
  const weeks = countWeeks(startDate, endDate)
  const trainingDays = new Set(periodEntries.map((entry) => entry.performed_at)).size
  const totalSets = periodEntries.reduce((total, entry) => total + Number(entry.sets_count), 0)
  const volumeKg = Math.round(periodEntries.reduce((total, entry) => total + setVolume(entry), 0))

  return {
    weeks,
    trainingDays,
    trainingDaysPerWeek: Number((trainingDays / weeks).toFixed(1)),
    totalSets,
    setsPerWeek: Number((totalSets / weeks).toFixed(1)),
    volumeKg,
    cardioSessions: periodCardio.length,
    cardioMinutes: periodCardio.reduce((total, entry) => total + Number(entry.duration_minutes), 0),
    muscles: summarizeMuscleVolume(periodEntries, muscleTargets, weeks),
    exercises: summarizeExercises(entries, startDate, endDate),
    records: findPersonalRecords(entries, startDate, endDate),
  }
}
