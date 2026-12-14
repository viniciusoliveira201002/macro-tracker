import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildWeeklyTrainingSeries,
  countWeeks,
  findPersonalRecords,
  getWeekStarts,
  summarizeExercises,
  summarizeMuscleVolume,
  summarizeTrainingPeriod,
} from './trainingAnalytics.js'

function set(overrides) {
  return {
    id: overrides.id,
    session_id: overrides.session_id,
    exercise_id: 'supino',
    exercise_name: 'Supino reto',
    muscle_group: 'peito',
    created_at: `${overrides.performed_at}T10:00:00Z`,
    set_number: 1,
    sets_count: 1,
    reps: 10,
    weight_kg: 60,
    ...overrides,
  }
}

const entries = [
  set({ id: 'a1', session_id: 'a', performed_at: '2026-11-30', reps: 10, weight_kg: 60 }),
  set({ id: 'a2', session_id: 'a', performed_at: '2026-11-30', set_number: 2, reps: 8, weight_kg: 62.5 }),
  set({ id: 'b1', session_id: 'b', performed_at: '2026-12-07', reps: 8, weight_kg: 65 }),
  set({ id: 'c1', session_id: 'c', performed_at: '2026-12-09', reps: 6, weight_kg: 60 }),
  set({
    id: 'd1',
    session_id: 'd',
    performed_at: '2026-12-08',
    exercise_id: 'agachamento',
    exercise_name: 'Agachamento',
    muscle_group: 'quadriceps',
    sets_count: 3,
    reps: 8,
    weight_kg: 100,
  }),
]

test('lists the mondays that cover a period, including partial weeks', () => {
  assert.deepEqual(getWeekStarts('2026-12-02', '2026-12-14'), ['2026-11-30', '2026-12-07', '2026-12-14'])
  assert.equal(countWeeks('2026-12-01', '2026-12-14'), 2)
})

test('aggregates sets, volume and training days per week', () => {
  const weekly = buildWeeklyTrainingSeries({
    entries,
    cardioEntries: [{ performed_at: '2026-12-08', duration_minutes: 30 }],
    startDate: '2026-11-30',
    endDate: '2026-12-13',
  })

  assert.equal(weekly.length, 2)
  assert.deepEqual(
    { sets: weekly[0].sets, volumeKg: weekly[0].volumeKg, trainingDays: weekly[0].trainingDays },
    { sets: 2, volumeKg: 1100, trainingDays: 1 }
  )
  assert.equal(weekly[1].sets, 5)
  assert.equal(weekly[1].volumeKg, 520 + 2400 + 360)
  assert.equal(weekly[1].trainingDays, 3)
  assert.equal(weekly[1].cardioMinutes, 30)
})

test('converts muscle group sets into weekly averages against targets', () => {
  const muscles = summarizeMuscleVolume(entries, { peito: 8 }, 2)
  const chest = muscles.find((muscle) => muscle.key === 'peito')
  assert.equal(chest.totalSets, 4)
  assert.equal(chest.weeklySets, 2)
  assert.equal(chest.targetRatio, 0.25)
  assert.equal(muscles.find((muscle) => muscle.key === 'costas').targetRatio, null)
})

test('summarizes one-rep-max change per exercise within the period', () => {
  const [bench, squat] = summarizeExercises(entries, '2026-11-30', '2026-12-13')
  assert.equal(bench.name, 'Supino reto')
  assert.equal(bench.sessions, 3)
  assert.equal(bench.bestWeight, 65)
  assert.equal(bench.firstOneRepMax, 80)
  assert.equal(bench.lastOneRepMax, 72)
  assert.equal(bench.oneRepMaxChangePercent, -10)
  assert.equal(squat.oneRepMaxChange, null)
})

test('flags personal records only when an earlier best exists', () => {
  const records = findPersonalRecords(
    [...entries, set({ id: 'e1', session_id: 'e', performed_at: '2026-12-12', reps: 5, weight_kg: 75 })],
    '2026-12-07',
    '2026-12-13'
  )

  assert.deepEqual(
    records.map((record) => [record.date, record.previousBest, record.oneRepMax]),
    [
      ['2026-12-12', 82.3, 87.5],
      ['2026-12-07', 80, 82.3],
    ]
  )
  assert.equal(records[0].reps, 5)
})

test('ignores entries outside the period in the totals', () => {
  const summary = summarizeTrainingPeriod({ entries, startDate: '2026-12-07', endDate: '2026-12-13' })
  assert.equal(summary.trainingDays, 3)
  assert.equal(summary.totalSets, 5)
  assert.equal(summary.setsPerWeek, 5)
})
