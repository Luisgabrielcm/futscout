export type CareerManagerMarket = {
  provider: 'FC_CAREER_MANAGER'
  amount: number
  currency: 'EUR'
  sourceUrl: string
  squadDate: '2026-12-15'
  sourceBuild: 1202
  eaClubId: string
  snapshotSha256: string
  originSnapshotSha256?: string
}

export function validCareerManagerMarket(reference: CareerManagerMarket, eaId: string) {
  if (reference?.provider !== 'FC_CAREER_MANAGER' || reference.currency !== 'EUR' ||
      !Number.isSafeInteger(reference.amount) || reference.amount <= 0 || reference.sourceBuild !== 1202 ||
      reference.squadDate !== '2026-12-15' || !/^[1-9][0-9]*$/.test(eaId) ||
      typeof reference.sourceUrl !== 'string' || !/^[a-f0-9]{64}$/.test(reference.snapshotSha256) ||
      reference.originSnapshotSha256 !== undefined && !/^[a-f0-9]{64}$/.test(reference.originSnapshotSha256)) return false
  const prefix = 'https://fccareermanager.app/fc27/players/' + eaId + '/'
  return reference.sourceUrl.startsWith(prefix) && /^[a-z0-9-]+$/.test(reference.sourceUrl.slice(prefix.length))
}
