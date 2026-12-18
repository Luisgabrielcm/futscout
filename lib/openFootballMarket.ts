export const openFootballMarketReleases = 'https://github.com/florentfougeres/OpenFootballBase-Data/releases/tag/'
export const openFootballDataLicense = 'https://creativecommons.org/licenses/by-sa/4.0/'

export type OpenFootballMarket = {
  provider: 'OPENFOOTBALLBASE'
  amount: number
  currency: 'EUR'
  snapshotDate: string
  datasetVersion: string
  season: string
  eaClubId: string
  snapshotSha256: string
  originSnapshotSha256?: string
}

export function validOpenFootballMarket(reference: OpenFootballMarket) {
  const date = new Date(reference?.snapshotDate + 'T00:00:00Z')
  return reference?.provider === 'OPENFOOTBALLBASE' &&
    reference.currency === 'EUR' && /^[1-9][0-9]*$/.test(reference.eaClubId) && /^[a-f0-9]{64}$/.test(reference.snapshotSha256) && /^20\d{2}\/\d{2}$/.test(reference.season) &&
    (reference.originSnapshotSha256 === undefined || /^[a-f0-9]{64}$/.test(reference.originSnapshotSha256)) &&
    Number.isSafeInteger(reference.amount) && reference.amount > 0 &&
    /^data-\d+\.\d+\.\d+$/.test(reference.datasetVersion) &&
    Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === reference.snapshotDate
}
