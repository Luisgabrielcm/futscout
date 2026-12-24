import { displayCatalogueClubName } from '../lib/sharedCatalogueVisuals'
import { selectedEaCatalog, selectedEaPlayer, type SelectedEaRow } from '../lib/selectedEaCatalog.server'
import { EA_OUTFIELD_ATTRIBUTE_FIELDS } from '../lib/eaRosterAttributeAdapter'
import type { DatabasePlayer } from '../mappers/mapDatabasePlayer'
import type { Player } from '../types/player'
import { prisma } from '../lib/prisma'
import { relationalReadClient } from './relationalRead.server'

type Identity = { id: string; externalId?: string | null; dateOfBirth: Date | null }

export function selectedAvailability(row: SelectedEaRow | null): Player['eaAvailability'] {
  const edition = selectedEaCatalog()?.edition
  return row && edition ? { available: row.available, edition, version: row.lastVersion } : undefined
}

export function selectedKeeper(row: SelectedEaRow) {
  const { gkDiving, gkHandling, gkKicking, gkPositioning, gkReflexes } = row.attributes
  if (row.position !== 'GOL' || [gkDiving, gkHandling, gkKicking, gkPositioning, gkReflexes].some(n => !Number.isInteger(n))) return null
  return { diving: gkDiving, handling: gkHandling, kicking: gkKicking, positioning: gkPositioning, reflexes: gkReflexes }
}

export function selectedOutfield(row: SelectedEaRow, legacy: DatabasePlayer['attributes']): DatabasePlayer['attributes'] {
  if (row.position === 'GOL') return null
  const values = row.gameAttributesAuthoritative ? row.attributes : { ...legacy, ...row.attributes }
  return Object.keys(EA_OUTFIELD_ATTRIBUTE_FIELDS).every(key => key.startsWith('gk') || Number.isInteger(values[key as keyof typeof values]))
    ? values as NonNullable<DatabasePlayer['attributes']> : row.gameAttributesAuthoritative ? null : legacy
}

export async function selectedClubBindings(rows: Identity[]) {
  const ids = [...new Set(rows.flatMap(p => selectedEaPlayer(p)?.club?.eaId ?? []))]
  if (!ids.length) return new Map<string, NonNullable<DatabasePlayer['club']>>()
  const args={ where: { eaImportVisibility: 'PUBLIC', externalId: { in: ids } }, include: { league: true } } as const
  const joined=await relationalReadClient(ids.length)
  const clubs = joined ? await joined.club.findMany({...args,relationLoadStrategy:'join'}) : await prisma.club.findMany(args)
  const matches = new Map<string, NonNullable<DatabasePlayer['club']>>()
  const duplicates = new Set<string>()
  for (const club of clubs) {
    if (!club.externalId) continue
    if (matches.has(club.externalId)) duplicates.add(club.externalId)
    matches.set(club.externalId, { ...club, name: displayCatalogueClubName(club) })
  }
  for (const id of duplicates) matches.delete(id)
  return matches
}

export function selectedDatabasePlayer<T extends DatabasePlayer>(base: T, clubs: ReadonlyMap<string, NonNullable<DatabasePlayer['club']>>): T {
  const row = selectedEaPlayer(base)
  if (!row) return base
  const keeper = selectedKeeper(row)
  const club = row.club ? clubs.get(row.club.eaId) ?? (base.club?.externalId === row.club.eaId ? base.club : null) : row.gameFreeAgent ? null : base.club
  return {
    ...base, officialOverall: row.overall ?? base.officialOverall, potential: row.potential ?? base.potential,
    position: row.position ?? base.position, secondaryPosition: row.position ? row.positions[0] ?? null : base.secondaryPosition,
    secondaryPositions: row.position ? row.positions : base.secondaryPositions,
    height: row.height ?? base.height, skillMoves: row.gameAttributesAuthoritative ? row.skillMoves : row.skillMoves ?? base.skillMoves,
    weakFootAbility: row.weakFoot ?? base.weakFootAbility, preferredFoot: row.foot === 1 ? 'Direito' : row.foot === 2 ? 'Esquerdo' : base.preferredFoot,
    attributes: selectedOutfield(row, base.attributes),
    goalkeeperAttributes: keeper ? { ...keeper, provider: 'EA_SQUADS', observedAt: new Date(row.observedAt) } : row.gameAttributesAuthoritative ? null : base.goalkeeperAttributes,
    playStyles: row.playStyles === 'UNCHANGED' ? base.playStyles : [], club
  }
}
