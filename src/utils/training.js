export const muscleGroups = [
  { key: 'peito', label: 'Peito' },
  { key: 'costas', label: 'Costas' },
  { key: 'ombros', label: 'Ombros' },
  { key: 'biceps', label: 'Bíceps' },
  { key: 'triceps', label: 'Tríceps' },
  { key: 'quadriceps', label: 'Quadríceps' },
  { key: 'posterior_coxa', label: 'Posterior de coxa' },
  { key: 'gluteos', label: 'Glúteos' },
  { key: 'panturrilhas', label: 'Panturrilhas' },
  { key: 'abdomen', label: 'Abdômen' },
  { key: 'pescoco', label: 'Pescoço' },
  { key: 'antebraco', label: 'Antebraço' },
]

export const muscleSubgroups = {
  peito: [
    { key: 'peitoral_superior', label: 'Peitoral superior' },
    { key: 'peitoral_medial', label: 'Peitoral medial' },
    { key: 'peitoral_inferior', label: 'Peitoral inferior' },
  ],
  costas: [
    { key: 'dorsal', label: 'Dorsal' },
    { key: 'upper_back', label: 'Upper back' },
    { key: 'eretores_coluna', label: 'Eretor da coluna' },
    { key: 'trapezio', label: 'Trapézio' },
  ],
  ombros: [
    { key: 'ombro_anterior', label: 'Porção anterior' },
    { key: 'ombro_medial', label: 'Porção medial' },
    { key: 'ombro_posterior', label: 'Porção posterior' },
  ],
  biceps: [{ key: 'biceps', label: 'Bíceps' }],
  triceps: [{ key: 'triceps', label: 'Tríceps' }],
  quadriceps: [{ key: 'quadriceps', label: 'Quadríceps' }],
  posterior_coxa: [{ key: 'posterior_coxa', label: 'Posterior de coxa' }],
  gluteos: [{ key: 'gluteos', label: 'Glúteos' }],
  panturrilhas: [{ key: 'panturrilhas', label: 'Panturrilhas' }],
  abdomen: [
    { key: 'abdomen_supra', label: 'Abdômen supra' },
    { key: 'abdomen_infra', label: 'Abdômen infra' },
  ],
  pescoco: [{ key: 'pescoco', label: 'Pescoço' }],
  antebraco: [
    { key: 'braquiorradial', label: 'Braquiorradial' },
    { key: 'flexores_antebraco', label: 'Flexores' },
    { key: 'extensores_antebraco', label: 'Extensores' },
    { key: 'pronadores_antebraco', label: 'Pronadores' },
  ],
}

export function getMuscleSubgroups(muscleGroup) {
  return muscleSubgroups[muscleGroup] || []
}

export function findSubgroup(subgroupKey) {
  return Object.entries(muscleSubgroups)
    .flatMap(([muscleGroup, subgroups]) =>
      subgroups.map((subgroup) => ({ ...subgroup, muscleGroup }))
    )
    .find((subgroup) => subgroup.key === subgroupKey)
}

export function createTrainingSetEntries(exercise, sessionId, performedAt) {
  return exercise.sets.map((set, index) => ({
    session_id: sessionId,
    exercise_id: exercise.exercise_id || null,
    set_number: index + 1,
    performed_at: performedAt,
    exercise_name: exercise.exercise_name.trim(),
    muscle_group: exercise.muscle_group,
    muscle_subgroup: exercise.muscle_subgroup,
    sets_count: 1,
    reps: Number(set.reps),
    weight_kg: Number(set.weight_kg),
  }))
}

export function groupTrainingEntries(entries) {
  const grouped = new Map()

  for (const entry of entries) {
    const key = entry.session_id || entry.id
    let session = grouped.get(key)
    if (!session) {
      session = {
        ...entry,
        id: key,
        entries: [],
        sets: [],
        sets_count: 0,
      }
      grouped.set(key, session)
    }

    const count = Number(entry.sets_count)
    session.entries.push(entry)
    session.sets.push({
      set_number: Number(entry.set_number || 1),
      count,
      reps: Number(entry.reps),
      weight_kg: Number(entry.weight_kg),
    })
    session.sets_count += count
  }

  return [...grouped.values()].map((session) => ({
    ...session,
    sets: session.sets.sort((left, right) => left.set_number - right.set_number),
  }))
}

function isSameExercise(left, right) {
  if (left.exercise_id && right.exercise_id) return left.exercise_id === right.exercise_id
  return normalizeExerciseName(left.exercise_name) === normalizeExerciseName(right.exercise_name)
}

export function findPreviousTrainingSession(session, sessions) {
  return sessions
    .filter((candidate) =>
      candidate.id !== session.id &&
      isSameExercise(candidate, session) &&
      (candidate.performed_at < session.performed_at ||
        (candidate.performed_at === session.performed_at &&
          (candidate.created_at < session.created_at ||
            (candidate.created_at === session.created_at && candidate.id < session.id))))
    )
    .sort(
      (left, right) =>
        right.performed_at.localeCompare(left.performed_at) ||
        right.created_at.localeCompare(left.created_at) ||
        String(right.id).localeCompare(String(left.id))
    )[0]
}

function formatLocalDate(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getWeekBounds(dateString) {
  const [year, month, day] = dateString.split('-').map(Number)
  const monday = new Date(year, month - 1, day)
  const dayOffset = (monday.getDay() + 6) % 7
  monday.setDate(monday.getDate() - dayOffset)
  const sunday = new Date(monday)
  sunday.setDate(sunday.getDate() + 6)

  return {
    start: formatLocalDate(monday),
    end: formatLocalDate(sunday),
  }
}

export function shiftDate(dateString, days) {
  const [year, month, day] = dateString.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  date.setDate(date.getDate() + days)
  return formatLocalDate(date)
}

export function summarizeTraining(entries, cardioEntries, muscleTargets = {}) {
  const setsByMuscle = Object.fromEntries(muscleGroups.map(({ key }) => [key, 0]))
  const setsBySubgroup = {}

  for (const entry of entries) {
    setsByMuscle[entry.muscle_group] =
      (setsByMuscle[entry.muscle_group] || 0) + Number(entry.sets_count)
    if (entry.muscle_subgroup) {
      setsBySubgroup[entry.muscle_subgroup] =
        (setsBySubgroup[entry.muscle_subgroup] || 0) + Number(entry.sets_count)
    }
  }

  return {
    muscles: muscleGroups.map(({ key, label }) => ({
      key,
      label,
      sets: setsByMuscle[key],
      target: Number(muscleTargets[key] || 0),
      subgroups: getMuscleSubgroups(key).map((subgroup) => ({
        ...subgroup,
        sets: setsBySubgroup[subgroup.key] || 0,
        target: Number(muscleTargets[subgroup.key] || 0),
      })),
    })),
    cardioSessions: cardioEntries.length,
    cardioMinutes: cardioEntries.reduce(
      (total, entry) => total + Number(entry.duration_minutes),
      0
    ),
  }
}

export function normalizeExerciseName(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

// Exercícios do catálogo com nome igual ou contido no nome digitado (ou vice-versa),
// ignorando acentos e maiúsculas. Ajuda a evitar "Supino inclinado" e
// "Supino inclinado com halteres" duplicados por engano.
export function findSimilarExercises(name, exercises) {
  const normalized = normalizeExerciseName(name)
  if (normalized.length < 3) return []
  return exercises.filter((exercise) => {
    const candidate = normalizeExerciseName(exercise.name)
    return candidate.includes(normalized) || normalized.includes(candidate)
  })
}

export function findExerciseByName(name, exercises) {
  const normalized = normalizeExerciseName(name)
  return exercises.find((exercise) => normalizeExerciseName(exercise.name) === normalized)
}

// 1RM estimado pela fórmula de Epley.
export function estimateOneRepMax(weightKg, reps) {
  const weight = Number(weightKg)
  const count = Number(reps)
  if (!(weight > 0) || !(count > 0)) return 0
  if (count === 1) return weight
  return Number((weight * (1 + count / 30)).toFixed(1))
}

export function buildExerciseProgression(entries) {
  return groupTrainingEntries(entries)
    .map((session) => {
      let topWeight = 0
      let topWeightReps = 0
      let bestOneRepMax = 0
      let volume = 0
      for (const set of session.sets) {
        if (set.weight_kg > topWeight || (set.weight_kg === topWeight && set.reps > topWeightReps)) {
          topWeight = set.weight_kg
          topWeightReps = set.reps
        }
        bestOneRepMax = Math.max(bestOneRepMax, estimateOneRepMax(set.weight_kg, set.reps))
        volume += set.count * set.reps * set.weight_kg
      }
      return {
        id: session.id,
        performed_at: session.performed_at,
        created_at: session.created_at,
        sets: session.sets,
        sets_count: session.sets_count,
        topWeight,
        topWeightReps,
        estimatedOneRepMax: bestOneRepMax,
        volume: Number(volume.toFixed(1)),
      }
    })
    .sort(
      (left, right) =>
        left.performed_at.localeCompare(right.performed_at) ||
        String(left.created_at).localeCompare(String(right.created_at))
    )
}
