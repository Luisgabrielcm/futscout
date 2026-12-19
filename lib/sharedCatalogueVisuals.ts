import data from './officialGameVisuals.json'
import { normalizeAssetReference, type AssetReference } from './assetPipeline'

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
}

const index = (data as typeof data & { shared?: Record<string, SharedVisual> }).shared ?? {}
const normalized = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const flags = new Map(Object.values(index).filter(row => row.context === 'GAME' && row.kind === 'flag')
  .flatMap(row => (row.aliases ?? []).map(alias => [normalized(alias), row.src] as const)))

export function publishedGameBrand(kind: 'club' | 'league', id?: string | null, eaId?: string | null): AssetReference | null {
  if (!id) return null
  const row = index['GAME:' + kind + ':' + id]
  if (row?.entityId !== id || row.kind !== kind || row.context !== 'GAME' || (eaId && row.eaId && row.eaId !== eaId)) return null
  return normalizeAssetReference({
    identity: { entityType: kind, provider: row.evidence === 'native' ? 'ea-ratings' : 'fc27-reviewed-visual',
      providerEntityId: row.eaId ?? id, assetType: kind === 'club' ? 'CREST' : 'LOGO' },
    entityId: id, sourceUrl: row.sourceUrl, storageUrl: row.src, contentHash: row.sha256,
    version: 1, fetchedAt: data.validatedAt, rightsStatus: 'APPROVED', displayPolicy: 'DISPLAY_ALLOWED', status: 'ACTIVE',
  })
}

export const publishedGameFlag = (country?: string | null) => country ? flags.get(normalized(country)) : undefined
export const publishedGameNationalCrest = (eaId: string) => index['GAME:national-team:' + eaId]?.src
