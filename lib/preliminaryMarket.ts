import type { SelectedEaRow } from './selectedEaCatalog.server'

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


export type ReviewedPreliminaryBatch = {
  snapshotSha256: string
  observations: (PreliminaryMarket & { eaId: string; playerId: string; birthDate: string })[]
}

export function applyReviewedPreliminaryBatch(catalog: {sourceSha256:string; players:Record<string,SelectedEaRow>},
  batch: ReviewedPreliminaryBatch) {
  if (batch.snapshotSha256 !== catalog.sourceSha256 || !Array.isArray(batch.observations))
    throw Error('PRELIMINARY_BATCH_SCOPE')
  const seen = new Set<string>()
  for (const { eaId, playerId, birthDate, ...entry } of batch.observations) {
    const row = catalog.players[eaId]
    if (seen.has(eaId) || !row?.available || row.gameFreeAgent || !row.club || row.playerId !== playerId ||
        (row.gameBirthDate ?? row.birthDate) !== birthDate || row.club?.eaId !== entry.eaClubId ||
        entry.snapshotSha256 !== catalog.sourceSha256 || entry.policyVersion !== 'futscout-preliminary-market-v1' ||
        entry.currency !== 'EUR' || !/^[a-f0-9]{64}$/.test(entry.inputSha256) ||
        !Number.isSafeInteger(entry.amount) || entry.amount <= 0) throw Error('PRELIMINARY_BATCH_IDENTITY')
    seen.add(eaId)
    if (!row.careerMoney?.MARKET_VALUE && !row.careerScouting?.displayedXvt) row.preliminaryMarket = entry
  }
}
