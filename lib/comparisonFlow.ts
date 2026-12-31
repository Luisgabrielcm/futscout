import { isPlayerSlug, normalizePlayerSlugs } from './playerSelections'
import { resolveAssetSource } from './assetPipeline'
import type { ComparisonContext } from './comparisonNavigation'
import type { Player } from '../types/player'
import type { SelectedPlayer } from '../types/playerSelection'

/** Public presentation only. Never persist these values as catalogue data. */
export type ComparisonIdentity = {
  slug: string; name: string; image?: string; nationality: string | null; additionalNationalities: string[]
  additionalSources?: Record<string, string>
  club: string | null; clubImageUrl?: string | null
  position: string; secondaryPositions: string[]; age: number | null; overall: number | null
}

export function comparisonIdentity(player: Player | SelectedPlayer, context: ComparisonContext): ComparisonIdentity {
  const club = typeof player.club === 'object' ? player.club : null
  const asset = club?.asset ?? ('clubAsset' in player ? player.clubAsset : null)
  const source = club?.imageUrl ?? ('clubImageUrl' in player ? player.clubImageUrl : null)
  const additional = 'confirmedAdditionalNationalities' in player ? [...(player.confirmedAdditionalNationalities ?? [])] : []
  const sources = 'additionalNationalitySources' in player ? player.additionalNationalitySources ?? {} : {}
  return { slug: player.slug, name: player.name, image: player.image, nationality: player.nationality ?? null,
    additionalNationalities: additional, additionalSources: Object.fromEntries(Object.entries(sources).filter(([code, label]) => additional.includes(code) && label === 'Wikidata')),
    club: typeof player.club === 'string' ? player.club : club?.name ?? null,
    clubImageUrl: resolveAssetSource(asset ?? source, 'club'), position: player.position,
    secondaryPositions: [...new Set([...(player.secondaryPositions ?? []), ...(player.secondaryPosition ? [player.secondaryPosition] : [])])],
    age: player.age, overall: context === 'GAME' ? player.baseOverall : null }
}

/** Replacement requires the exact identity the user explicitly chose to change. */
export function selectComparisonPlayer(current: readonly string[], slug: string, replace?: string, insertAt?: 0 | 1) {
  const slugs = normalizePlayerSlugs(current, 2)
  if (!isPlayerSlug(slug)) return { slugs, status: 'invalid' as const }
  if (slugs.includes(slug)) return { slugs, status: 'duplicate' as const }
  if (replace !== undefined) {
    const index = slugs.indexOf(replace)
    if (index < 0) return { slugs, status: 'stale' as const }
    const next = [...slugs]; next[index] = slug
    return { slugs: next, status: 'replaced' as const }
  }
  if (slugs.length === 2) return { slugs, status: 'full' as const }
  return { slugs: insertAt === 0 ? [slug, ...slugs] : [...slugs, slug], status: 'added' as const }
}

/** A saved side applies only to that same lone identity, never a later pair. */
export function comparisonSingleSlot(params: URLSearchParams, selected: readonly string[]): 0 | 1 {
  const before = normalizePlayerSlugs((params.get('players') ?? '').split(','), 2)
  const current = normalizePlayerSlugs(selected, 2)
  return params.get('selectionSlot') === '1' && before.length === 1 && current.length === 1 && before[0] === current[0] ? 1 : 0
}

export function comparisonContext(path: string, params: URLSearchParams, fallback: ComparisonContext): ComparisonContext {
  if (/\/jogadores\/[^/]+\/vida-real(?:\/|$)/.test(path)) return 'REAL'
  if (/^\/(?:pt|en)\/jogadores\/[^/]+(?:\/|$)/.test(path)) return 'GAME'
  const contextual = /\/(?:comparar|favoritos|elencos)(?:\/|$)/.test(path)
  const explicit = contextual ? params.get('context') ?? params.get('membershipContext') : params.get('membershipContext') ?? params.get('context')
  if (explicit === 'GAME' || explicit === 'REAL') return explicit
  const catalog = new URLSearchParams(params.get('catalog') ?? '')
  const inherited = catalog.get('membershipContext')
  return inherited === 'GAME' || inherited === 'REAL' ? inherited : fallback
}
