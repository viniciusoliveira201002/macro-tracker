import assert from 'node:assert/strict'
import test from 'node:test'
import { calculateDailyTargets } from './bodyMetrics.js'

test('calculates Mifflin-St Jeor TDEE and macro targets', () => {
  const targets = calculateDailyTargets(
    {
      sex: 'female',
      age_years: 30,
      height_cm: 165,
      activity_level: 'moderate',
      goal_mode: 'maintain',
    },
    60
  )

  assert.deepEqual(targets, {
    calories: 2046,
    protein: 108,
    carbs: 296,
    fat: 48,
    bmr: 1320,
  })
})

test('rejects incomplete or invalid profiles', () => {
  assert.throws(
    () => calculateDailyTargets({ sex: 'unknown', age_years: 30 }, 60),
    /Complete os dados do perfil/
  )
})
