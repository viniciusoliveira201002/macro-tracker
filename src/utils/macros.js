export function calculateItemMacros(food, quantity) {
  const factor = food.serving_unit === '100g' ? Number(quantity) / 100 : Number(quantity)
  return {
    calories: Number((Number(food.calories) * factor).toFixed(1)),
    protein: Number((Number(food.protein) * factor).toFixed(1)),
    carbs: Number((Number(food.carbs) * factor).toFixed(1)),
    fat: Number((Number(food.fat) * factor).toFixed(1)),
  }
}

export function getTodayISO() {
  const now = new Date()
  const offset = now.getTimezoneOffset() * 60000
  return new Date(now.getTime() - offset).toISOString().split('T')[0]
}