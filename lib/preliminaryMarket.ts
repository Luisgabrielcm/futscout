export type PreliminaryMarket = {
  amount: number
  currency: 'EUR'
  policyVersion: 'futscout-preliminary-market-v1'
  snapshotSha256: string
  eaClubId: string
  inputSha256: string
}

export function gamePreliminaryMarketAmount(
  preliminary: Pick<PreliminaryMarket, 'amount'> | undefined,
  context: 'GAME' | 'REAL' | undefined,
  readState: string | undefined,
  currentValue: number | null,
  hasCareerValue: boolean,
  freeAgentEconomics: boolean,
) {
  return preliminary && context === 'GAME' && readState === 'MISSING_CURRENT' &&
    currentValue === null && !hasCareerValue && !freeAgentEconomics ? preliminary.amount : null
}
