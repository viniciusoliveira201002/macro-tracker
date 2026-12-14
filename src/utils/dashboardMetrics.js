import { bodyMetricFields } from './bodyMetrics.js'
import { getTodayISO } from './macros.js'

function shiftDate(dateValue, offset) {
  const [year, month, day] = dateValue.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + offset)).toISOString().slice(0, 10)
}

export function getDashboardDates(days, endDate = getTodayISO()) {
  return Array.from({ length: days }, (_, index) => shiftDate(endDate, index - days + 1))
}

export function buildDashboardSeries({
  dates,
  logs,
  waterLogs,
  measurements,
  goals,
  waterGoalMl,
}) {
  const dailyTotals = new Map()
  const dailyWater = new Map()
  const dailyMeasurements = new Map()
  const sortedGoals = [...goals].sort(
    (a, b) =>
      a.effective_date.localeCompare(b.effective_date) ||
      String(a.updated_at).localeCompare(String(b.updated_at))
  )

  for (const log of logs) {
    const totals = dailyTotals.get(log.log_date) || {
      calories: 0,
      protein: 0,
      carbs: 0,
      fat: 0,
    }
    totals.calories += Number(log.calculated_kcal)
    totals.protein += Number(log.calculated_prot)
    totals.carbs += Number(log.calculated_carb)
    totals.fat += Number(log.calculated_fat)
    dailyTotals.set(log.log_date, totals)
  }

  for (const entry of waterLogs) {
    dailyWater.set(entry.log_date, (dailyWater.get(entry.log_date) || 0) + Number(entry.amount_ml))
  }

  // As medidas podem incluir registros anteriores ao período: eles servem para
  // saber o peso vigente no início (usado na proteína por kg).
  const sortedMeasurements = [...measurements].sort(
    (a, b) =>
      a.recorded_at.localeCompare(b.recorded_at) ||
      String(a.created_at).localeCompare(String(b.created_at))
  )
  for (const entry of sortedMeasurements) {
    dailyMeasurements.set(entry.recorded_at, entry)
  }
  let measurementIndex = 0
  let currentWeight = null

  let goalIndex = 0
  let activeGoal = null

  return dates.map((date) => {
    while (goalIndex < sortedGoals.length && sortedGoals[goalIndex].effective_date <= date) {
      activeGoal = sortedGoals[goalIndex]
      goalIndex += 1
    }

    while (
      measurementIndex < sortedMeasurements.length &&
      sortedMeasurements[measurementIndex].recorded_at <= date
    ) {
      currentWeight = Number(sortedMeasurements[measurementIndex].weight_kg)
      measurementIndex += 1
    }

    const totals = dailyTotals.get(date) || { calories: 0, protein: 0, carbs: 0, fat: 0 }
    const measurement = dailyMeasurements.get(date)
    const bodyValues = Object.fromEntries(
      bodyMetricFields.map(({ column, seriesKey }) => [
        seriesKey,
        measurement?.[column] == null ? null : Number(measurement[column]),
      ])
    )

    return {
      date,
      label: `${date.slice(8)}/${date.slice(5, 7)}`,
      calories: totals.calories,
      calorieTarget: activeGoal ? Number(activeGoal.calories) : null,
      protein: totals.protein,
      proteinTarget: activeGoal ? Number(activeGoal.protein) : null,
      carbs: totals.carbs,
      carbsTarget: activeGoal ? Number(activeGoal.carbs) : null,
      fat: totals.fat,
      fatTarget: activeGoal ? Number(activeGoal.fat) : null,
      waterLiters: (dailyWater.get(date) || 0) / 1000,
      waterGoalLiters: Number(waterGoalMl) / 1000,
      currentWeightKg: currentWeight,
      proteinPerKg:
        currentWeight && totals.protein > 0
          ? Number((totals.protein / currentWeight).toFixed(2))
          : null,
      ...bodyValues,
    }
  })
}
