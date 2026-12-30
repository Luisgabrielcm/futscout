import data from './officialGameVisuals.json'
import nativeCompetitions from './fc27NativeCompetitionVisuals.json'
import { normalizeAssetReference, type AssetReference } from './assetPipeline'
import {searchRelevance} from './searchNormalization'

type SharedVisual = {
  context: 'GAME'
  kind: 'club' | 'league' | 'flag' | 'national-team'
  entityId: string
  sourceUrl: string
  src: string
  sha256: string
  evidence: 'native' | 'alternative' | 'supplier'
  eaId?: string
  aliases?: string[]
  displayName?: string
  formerName?: string
}

const index = (data as unknown as { shared?: Record<string, SharedVisual> }).shared ?? {}
const nativeLeagueVisuals = new Map(nativeCompetitions.map(row => [row.entityId, row]))
const normalized = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const flags = new Map(Object.values(index).filter(row => row.context === 'GAME' && row.kind === 'flag')
  .flatMap(row => (row.aliases ?? []).map(alias => [normalized(alias), row.src] as const)))

export function publishedGameBrand(kind: 'club' | 'league', id?: string | null, eaId?: string | null): AssetReference | null {
  if (!id) return null
  const row = index['GAME:' + kind + ':' + id] ?? (kind === 'league' ? nativeLeagueVisuals.get(id) : undefined)
  if (row?.entityId !== id || row.kind !== kind || row.context !== 'GAME' || (eaId && row.eaId && row.eaId !== eaId)) return null
  return normalizeAssetReference({
    identity: { entityType: kind, provider: row.evidence === 'native' ? 'ea-ratings' : 'fc27-reviewed-visual',
      providerEntityId: row.eaId ?? id, assetType: kind === 'club' ? 'CREST' : 'LOGO' },
    entityId: id, sourceUrl: row.sourceUrl, storageUrl: row.src, contentHash: row.sha256,
    version: 1, fetchedAt: data.validatedAt, rightsStatus: 'APPROVED', displayPolicy: 'DISPLAY_ALLOWED', status: 'ACTIVE',
  })
}

export function nativeGameTournaments(search = '') {
  const term = normalized(search)
  return nativeCompetitions
    .filter(row => row.isTournament && normalized(row.name + ' ' + row.observedMark).includes(term))
    .map(row => ({
      id: row.entityId,
      name: row.name,
      slug: row.slug,
      country: row.country,
      _count: { clubs: 0 },
      asset: publishedGameBrand('league', row.entityId, row.eaId),
    }))
}

export function displayCatalogueClubName(club: { id?: string | null; name: string; externalId?: string | null }): string {
  const record = index['GAME:club:' + club.id]
  if (!record?.displayName || (club.externalId && record.eaId !== club.externalId)) return club.name
  return club.name === record.formerName ? record.displayName : club.name
}

export function catalogueClubNameAliases(search: string): string[] {
  const term = normalized(search)
  if (!term) return []
  return Object.values(index).filter(row => row.kind === 'club' &&
    [row.displayName, row.formerName].some(name => name && searchRelevance(name,term)>0))
    .map(row => row.entityId)
}
export const catalogueClubNameAliasEntries=()=>Object.values(index).filter(row=>row.kind==='club').flatMap(row=>[row.displayName,row.formerName].flatMap(name=>name?[{id:row.entityId,name}]:[]))

export const publishedGameFlag = (country?: string | null) => country ? flags.get(normalized(country)) : undefined
export const publishedGameNationalCrest = (eaId: string) => index['GAME:national-team:' + eaId]?.src
