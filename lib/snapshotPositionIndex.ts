type RatedPosition = { id: string; position: string; secondaryPositions: readonly string[]; overall: number }

function lowerBound<T extends RatedPosition>(rows: readonly T[], value: number) {
  let lo = 0, hi = rows.length
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (rows[mid].overall < value) lo = mid + 1
    else hi = mid
  }
  return lo
}

export function snapshotPositionIndex<T extends RatedPosition>(rows: Iterable<T>) {
  const byPosition = new Map<string, T[]>()
  for (const row of rows) {
    for (const position of new Set([row.position, ...row.secondaryPositions])) {
      const group = byPosition.get(position)
      if (group) group.push(row)
      else byPosition.set(position, [row])
    }
  }
  for (const group of byPosition.values()) group.sort((a, b) => a.overall - b.overall)

  return function candidates(positions: readonly string[], minOverall: number, maxOverall: number) {
    const matched = new Map<string, T>()
    for (const position of positions) {
      const group = byPosition.get(position)
      if (!group) continue
      for (let i = lowerBound(group, minOverall); i < group.length && group[i].overall <= maxOverall; i++) {
        matched.set(group[i].id, group[i])
      }
    }
    return matched.values()
  }
}
