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

  for (const entry of entries) {
    setsByMuscle[entry.muscle_group] =
      (setsByMuscle[entry.muscle_group] || 0) + Number(entry.sets_count)
  }

  return {
    muscles: muscleGroups.map(({ key, label }) => ({
      key,
      label,
      sets: setsByMuscle[key],
      target: Number(muscleTargets[key] || 0),
    })),
    cardioSessions: cardioEntries.length,
    cardioMinutes: cardioEntries.reduce(
      (total, entry) => total + Number(entry.duration_minutes),
      0
    ),
  }
}
