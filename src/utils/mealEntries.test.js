import assert from 'node:assert/strict'
import test from 'node:test'
import { groupMealEntries } from './mealEntries.js'

test('keeps repeated meal occasions separate while grouping their food rows', () => {
  const entries = groupMealEntries([
    { id: '1', meal_entry_id: 'meal-a', meal_label: 'Almoço', created_at: '2026-12-01T12:00:00Z' },
    { id: '2', meal_entry_id: 'meal-a', meal_label: 'Almoço', created_at: '2026-12-01T12:00:00Z' },
    { id: '3', meal_entry_id: 'meal-b', meal_label: 'Almoço', created_at: '2026-12-01T18:00:00Z' },
  ])

  assert.equal(entries.length, 2)
  assert.deepEqual(entries.map((entry) => entry.items.length), [2, 1])
  assert.deepEqual(entries.map((entry) => entry.occurrence), [1, 2])
  assert.deepEqual(entries.map((entry) => entry.totalOccurrences), [2, 2])
})
