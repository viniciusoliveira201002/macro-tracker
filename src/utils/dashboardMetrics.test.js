import assert from 'node:assert/strict'
import test from 'node:test'
import { buildDashboardSeries, getDashboardDates } from './dashboardMetrics.js'

test('creates a range of dates without timezone drift', () => {
  assert.deepEqual(getDashboardDates(3, '2026-01-02'), [
    '2025-12-31',
    '2026-01-01',
    '2026-01-02',
  ])
})

test('aggregates daily intake and applies the latest effective goal', () => {
  const [day] = buildDashboardSeries({
    dates: ['2026-12-01'],
    logs: [
      {
        log_date: '2026-12-01',
        calculated_kcal: 500,
        calculated_prot: 20,
        calculated_carb: 50,
        calculated_fat: 10,
      },
      {
        log_date: '2026-12-01',
        calculated_kcal: 300,
        calculated_prot: 10,
        calculated_carb: 30,
        calculated_fat: 5,
      },
    ],
    waterLogs: [{ log_date: '2026-12-01', amount_ml: 750 }],
    measurements: [{ recorded_at: '2026-12-01', weight_kg: 72.5, waist_cm: 80 }],
    goals: [{ effective_date: '2026-11-30', calories: 2000, protein: 120, carbs: 220, fat: 70 }],
    waterGoalMl: 5000,
  })

  assert.equal(day.calories, 800)
  assert.equal(day.protein, 30)
  assert.equal(day.waterLiters, 0.75)
  assert.equal(day.waterGoalLiters, 5)
  assert.equal(day.weightKg, 72.5)
  assert.equal(day.calorieTarget, 2000)
})
