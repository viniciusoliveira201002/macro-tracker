export function groupMealEntries(logs) {
  const grouped = new Map()

  for (const log of logs) {
    const id = log.meal_entry_id || log.id
    let group = grouped.get(id)

    if (!group) {
      group = {
        id,
        label: log.meal_label || 'Refeição',
        createdAt: log.created_at,
        items: [],
      }
      grouped.set(id, group)
    }

    group.items.push(log)
  }

  const entries = [...grouped.values()].sort((a, b) =>
    String(a.createdAt || '').localeCompare(String(b.createdAt || ''))
  )
  const totalsByLabel = new Map()
  const occurrencesByLabel = new Map()

  for (const entry of entries) {
    totalsByLabel.set(entry.label, (totalsByLabel.get(entry.label) || 0) + 1)
  }

  return entries.map((entry) => {
    const occurrence = (occurrencesByLabel.get(entry.label) || 0) + 1
    occurrencesByLabel.set(entry.label, occurrence)

    return {
      ...entry,
      occurrence,
      totalOccurrences: totalsByLabel.get(entry.label),
    }
  })
}
