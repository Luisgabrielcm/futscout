import snapshot from './data/fc27ClubGameData.json'

type Budget = { budgetEur: number; sourceName: string; match: 'EXACT_NAME_GENDER' | 'REVIEWED_ALIAS' }

/** Native FC27 base stars and separately sourced starting Career budget, keyed only by EA team ID. */
export function fc27ClubGameData(eaTeamId: string | null | undefined): { stars: number | null; budgetEur: number | null } {
  if (!eaTeamId || !/^[1-9]\d*$/.test(eaTeamId)) return { stars: null, budgetEur: null }
  const entry = (snapshot.clubs as unknown as Record<string, [number, Budget | null]>)[eaTeamId]
  if (!entry) return { stars: null, budgetEur: null }
  const [overall, budget] = entry
  const range = snapshot.starBoundaries.find(boundary => overall >= boundary.starratingfrom && overall <= boundary.starratingto)
  return {
    stars: overall > 0 && range && Number.isFinite(range.stars) ? range.stars : null,
    budgetEur: budget && Number.isSafeInteger(budget.budgetEur) && budget.budgetEur >= 0 ? budget.budgetEur : null,
  }
}
