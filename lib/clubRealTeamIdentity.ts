import admissions from './data/clubRealTeamIdentities.json'

export type RealTeamClub = { id: string; slug: string; externalId?: string | null; apiFootballId: number | null; leagueId?: string }
export const hasRealTeamAdmission = (clubId:string) => admissions.some(row=>row.clubId===clubId)

/** An edition-scoped Real association does not rewrite the EA catalogue or its legacy provider field. */
export function realTeamProviderId(club: RealTeamClub, season?: number): number | null {
  const rows = admissions.filter(row => row.clubId === club.id && (season === undefined || row.season === season))
  if (!rows.length) return club.apiFootballId
  if (rows.length !== 1) throw Error('REAL_TEAM_ADMISSION_AMBIGUOUS')
  const row = rows[0]
  if (row.slug !== club.slug || row.eaClubId !== club.externalId ||
      row.expectedCatalogLeagueId !== club.leagueId || row.expectedCatalogApiFootballId !== club.apiFootballId)
    throw Error('REAL_TEAM_CATALOGUE_IDENTITY_CHANGED')
  return row.providerTeamId
}
