import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createTrainingSetEntries,
  findPreviousTrainingSession,
  getMuscleSubgroups,
  getWeekBounds,
  groupTrainingEntries,
  shiftDate,
  summarizeTraining,
} from './training.js'

test('gets Monday-to-Sunday bounds when the date falls on either end of the week', () => {
  assert.deepEqual(getWeekBounds('2026-12-07'), {
    start: '2026-12-07',
    end: '2026-12-13',
  })
  assert.deepEqual(getWeekBounds('2026-12-13'), {
    start: '2026-12-07',
    end: '2026-12-13',
  })
})

test('shifts dates across month boundaries without UTC conversion', () => {
  assert.equal(shiftDate('2026-12-01', -1), '2026-11-30')
  assert.equal(shiftDate('2026-12-31', 1), '2027-01-01')
})

test('summarizes all exercise sets and cardio sessions against weekly targets', () => {
  const summary = summarizeTraining(
    [
      { muscle_group: 'peito', sets_count: 3 },
      { muscle_group: 'peito', sets_count: 4 },
      { muscle_group: 'costas', sets_count: 2 },
      { muscle_group: 'pescoco', sets_count: 1 },
      { muscle_group: 'antebraco', sets_count: 2 },
    ],
    [{ duration_minutes: 25 }, { duration_minutes: 35 }],
    { peito: 10 }
  )

  const chest = summary.muscles.find((muscle) => muscle.key === 'peito')
  assert.equal(chest.key, 'peito')
  assert.equal(chest.label, 'Peito')
  assert.equal(chest.sets, 7)
  assert.equal(chest.target, 10)
  assert.equal(summary.cardioSessions, 2)
  assert.equal(summary.cardioMinutes, 60)
  assert.equal(summary.muscles.find((muscle) => muscle.key === 'pescoco').sets, 1)
  assert.equal(summary.muscles.find((muscle) => muscle.key === 'antebraco').sets, 2)
})

test('summarizes series by each muscle subgroup and preserves the main-group total', () => {
  const summary = summarizeTraining(
    [
      { muscle_group: 'peito', muscle_subgroup: 'peitoral_superior', sets_count: 4 },
      { muscle_group: 'peito', muscle_subgroup: 'peitoral_inferior', sets_count: 3 },
    ],
    [],
    { peitoral_superior: 8, peitoral_inferior: 6 }
  )

  const chest = summary.muscles.find((muscle) => muscle.key === 'peito')
  assert.equal(chest.sets, 7)
  assert.equal(chest.subgroups.find((subgroup) => subgroup.key === 'peitoral_superior').sets, 4)
  assert.equal(chest.subgroups.find((subgroup) => subgroup.key === 'peitoral_inferior').target, 6)
  assert.deepEqual(getMuscleSubgroups('ombros').map((subgroup) => subgroup.key), [
    'ombro_anterior',
    'ombro_medial',
    'ombro_posterior',
  ])
})

test('creates an independent database entry for each set with its own reps and load', () => {
  const entries = createTrainingSetEntries(
    {
      exercise_name: ' Agachamento ',
      muscle_group: 'quadriceps',
      muscle_subgroup: 'quadriceps',
      sets: [
        { reps: '8', weight_kg: '30' },
        { reps: '7', weight_kg: '32.5' },
        { reps: '6', weight_kg: '35' },
      ],
    },
    'session-1',
    '2026-12-04'
  )

  assert.deepEqual(entries, [
    {
      session_id: 'session-1',
      set_number: 1,
      performed_at: '2026-12-04',
      exercise_name: 'Agachamento',
      muscle_group: 'quadriceps',
      muscle_subgroup: 'quadriceps',
      sets_count: 1,
      reps: 8,
      weight_kg: 30,
    },
    {
      session_id: 'session-1',
      set_number: 2,
      performed_at: '2026-12-04',
      exercise_name: 'Agachamento',
      muscle_group: 'quadriceps',
      muscle_subgroup: 'quadriceps',
      sets_count: 1,
      reps: 7,
      weight_kg: 32.5,
    },
    {
      session_id: 'session-1',
      set_number: 3,
      performed_at: '2026-12-04',
      exercise_name: 'Agachamento',
      muscle_group: 'quadriceps',
      muscle_subgroup: 'quadriceps',
      sets_count: 1,
      reps: 6,
      weight_kg: 35,
    },
  ])
})

test('groups newly recorded sets while keeping legacy aggregate records intact', () => {
  const sessions = groupTrainingEntries([
    {
      id: 'set-1',
      session_id: 'session-1',
      set_number: 1,
      exercise_name: 'Agachamento',
      sets_count: 1,
      reps: 8,
      weight_kg: 30,
      performed_at: '2026-12-04',
      created_at: '2026-12-04T10:00:00Z',
    },
    {
      id: 'set-2',
      session_id: 'session-1',
      set_number: 2,
      exercise_name: 'Agachamento',
      sets_count: 1,
      reps: 7,
      weight_kg: 32.5,
      performed_at: '2026-12-04',
      created_at: '2026-12-04T10:00:00Z',
    },
    {
      id: 'legacy',
      exercise_name: 'Agachamento',
      sets_count: 3,
      reps: 10,
      weight_kg: 25,
      performed_at: '2026-12-03',
      created_at: '2026-12-03T10:00:00Z',
    },
  ])

  assert.equal(sessions.length, 2)
  assert.equal(sessions[0].sets_count, 2)
  assert.deepEqual(sessions[0].sets, [
    { set_number: 1, count: 1, reps: 8, weight_kg: 30 },
    { set_number: 2, count: 1, reps: 7, weight_kg: 32.5 },
  ])
  assert.equal(sessions[1].sets_count, 3)
  assert.equal(sessions[1].sets[0].count, 3)
  assert.equal(findPreviousTrainingSession(sessions[0], sessions), sessions[1])
})
