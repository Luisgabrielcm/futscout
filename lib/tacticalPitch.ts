/** Presentation only. Input order and IDs are the recorded tactical slots,
 * never a player's preferred position. No roster, formation or link is inferred. */
export type TacticalSlot = { id: string; position: string }
export type TacticalPlacement<T> = { slot: T; column: number }
const columns: Record<number, readonly number[]> = {
  1: [9], 2: [6, 12], 3: [4, 9, 14], 4: [1, 6, 12, 17], 5: [1, 5, 9, 13, 17],
}
const wide = new Set(['PE', 'PD', 'ME', 'MD', 'LE', 'LD'])
const midfield = new Set(['MC', 'VOL', 'MEI', 'ME', 'MD'])

export function tacticalPitchRows<T extends TacticalSlot>(rows: readonly (readonly T[])[]): TacticalPlacement<T>[][] {
  return rows.flatMap(row => {
    if (!row.length || !columns[row.length]) return []
    const xs = row.length === 3 && row.some(slot => wide.has(slot.position)) ? [1, 9, 17] : columns[row.length]
    const placements = row.map((slot, i) => ({ slot, column: xs[i] }))
    // The existing 4-3-3 variants store mixed midfield roles on one logical
    // row. Separate their tactical depths without changing their saved slots.
    const has = (position: string) => row.some(slot => slot.position === position)
    const staggeredMidfield = (has('MC') && (has('VOL') || has('MEI'))) ||
      (row.length === 3 && has('VOL') && has('ME') && has('MD'))
    const mixed = staggeredMidfield && row.every(slot => midfield.has(slot.position)) &&
      new Set(row.map(slot => slot.position === 'VOL' ? 2 : slot.position === 'MEI' ? 0 : 1)).size > 1
    if (!mixed) return [placements]
    return [0, 1, 2].map(tier => placements.filter(({slot}) =>
      (slot.position === 'VOL' ? 2 : slot.position === 'MEI' ? 0 : 1) === tier)).filter(band => band.length)
  })
}
