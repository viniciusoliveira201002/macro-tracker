import assert from 'node:assert/strict'
import test from 'node:test'
import { buildReport, buildReportCsv, buildReportTables, buildSummaryLines, formatCell, listDates } from './reports.js'

const data = {
  startDate: '2026-12-01',
  endDate: '2026-12-03',
  logs: [
    { log_date: '2026-12-01', calculated_kcal: 2100, calculated_prot: 150, calculated_carb: 200, calculated_fat: 70 },
    { log_date: '2026-12-02', calculated_kcal: 1500, calculated_prot: 100, calculated_carb: 150, calculated_fat: 50 },
  ],
  waterLogs: [{ log_date: '2026-12-01', amount_ml: 3000 }],
  measurements: [
    { recorded_at: '2026-11-20', created_at: '1', weight_kg: 81 },
    { recorded_at: '2026-12-01', created_at: '2', weight_kg: 80, arm_cm: 38, calf_cm: 37 },
    { recorded_at: '2026-12-03', created_at: '3', weight_kg: 80.5, arm_cm: 38.5, calf_cm: 37.4 },
  ],
  goals: [{ effective_date: '2026-11-01', calories: 2000, protein: 150, carbs: 200, fat: 70 }],
  trainingEntries: [
    {
      id: 'a', session_id: 'a', exercise_id: 'x', exercise_name: 'Remada; curvada', muscle_group: 'costas',
      performed_at: '2026-12-02', created_at: '1', set_number: 1, sets_count: 3, reps: 10, weight_kg: 50,
    },
  ],
  cardioEntries: [{ performed_at: '2026-12-03', activity_name: 'Bike', duration_minutes: 20 }],
  trainingGoals: { muscle_set_targets: { costas: 12 } },
  waterGoalMl: 3000,
}

test('lists every date in the period', () => {
  assert.deepEqual(listDates('2026-12-30', '2027-01-01'), ['2026-12-30', '2026-12-31', '2027-01-01'])
})

test('builds nutrition adherence, body changes and training totals', () => {
  const report = buildReport(data, { generatedAt: '2026-12-14T00:00:00Z' })

  assert.equal(report.nutrition.loggedDays, 2)
  assert.equal(report.nutrition.averageCalories, 1800)
  assert.equal(report.nutrition.caloriesOnTargetDays, 1)
  assert.equal(report.nutrition.proteinHitDays, 1)
  assert.equal(report.nutrition.averageProteinPerKg, 1.56)
  assert.equal(report.hydration.goalHitDays, 1)

  const calf = report.body.changes.find((change) => change.label === 'Panturrilha')
  assert.equal(calf.change, 0.4)
  assert.equal(report.body.entries.length, 2)

  assert.equal(report.training.totalSets, 3)
  assert.equal(report.training.volumeKg, 1500)
  assert.equal(report.training.cardioMinutes, 20)
})

test('only includes the selected sections', () => {
  const report = buildReport(data, { sections: ['body'] })
  assert.equal(report.training, undefined)
  assert.equal(report.nutrition, undefined)
  assert.deepEqual(
    buildReportTables(report).map((table) => table.section),
    ['body', 'body']
  )
  assert.equal(buildSummaryLines(report).length, 2)
})

test('exports a semicolon CSV with decimal commas and escaped text', () => {
  const csv = buildReportCsv(buildReport(data, { sections: ['training', 'body'] }))
  assert.ok(csv.startsWith('﻿'))
  assert.match(csv, /"Remada; curvada";Costas;1;3;1500;50,0;66,7;\r\n/)
  assert.match(csv, /Panturrilha;cm;01\/12\/2026;37,0;03\/12\/2026;37,4;0,4/)
})

test('formats cells for display', () => {
  assert.equal(formatCell(1234.5, 'int'), '1.235')
  assert.equal(formatCell(2.5, 'signed'), '+2,5')
  assert.equal(formatCell(null, 'dec1'), '—')
  assert.equal(formatCell('2026-12-01', 'date'), '01/12/2026')
})
