import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as selections from '../../../lib/playerSelections'
import * as attributes from '../../../lib/eaRosterAttributeAdapter'
import { calculateAge, mapPlayStyles } from '../../../mappers/mapDatabasePlayer'
import type { SelectedEaRow } from '../../../lib/selectedEaCatalog.server'
import type { DatabasePlayer } from '../../../mappers/mapDatabasePlayer'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'

const game = {
  playerId: 'p1', birthDate: '2000-01-01', gameBirthDate: '2002-04-15', gameName: 'Nome do elenco',
  position: 'GOL', positions: [], roles: [], overall: 80, potential: 88,
  available: true, lastVersion: '1202', observedAt: '2026-12-16T00:00:00.000Z',
  gameAttributesAuthoritative: true, attributes: { gkDiving: 72 }, playStyles: 'ZERO',
  height: 196, weight: 79, skillMoves: null, weakFoot: 3, foot: 2, reputation: 1,
  bodyCode: 5, accelerate: 'Lengthy', club: null,
} satisfies SelectedEaRow
const keeper = { diving: 71, handling: 80, kicking: 70, positioning: 90, reflexes: 80, provider: 'LEGACY', observedAt: new Date() }
const canonical = {
  id: 'p1', name: 'Nome canônico', slug: 'jogador', externalId: '123', dateOfBirth: new Date('2000-01-01'),
  position: 'GOL', secondaryPosition: null, secondaryPositions: [], skillMoves: 3,
  officialOverall: 79, height: 196, attributes: null, preferredFoot: 'Esquerdo', weakFootAbility: 3,
  potential: 88, club: null, goalkeeperAttributes: keeper, playStyles: [],
} as unknown as DatabasePlayer

test('official goalkeeper gaps never revive pre-selection skills or attributes', () => {
  const service = loadCatalogModule<typeof import('../../../services/selectedEaPlayerRead')>('services/selectedEaPlayerRead.ts', {
    '../lib/selectedEaCatalog.server': { selectedEaPlayer: () => game, selectedRosterMembership: () => undefined, selectedEaCatalog: () => ({ edition: 'FC27' }) },
    '../lib/prisma': { prisma: {} },
    '../lib/eaRosterAttributeAdapter': attributes,
  })
  const result = service.selectedDatabasePlayer(canonical, new Map())
  assert.equal(result.skillMoves, null)
  assert.equal(result.goalkeeperAttributes, null)
  assert.equal(result.officialOverall, 80)
  assert.equal(canonical.goalkeeperAttributes, keeper)
  assert.equal(canonical.skillMoves, 3)
})

test('comparison and favorites use the official Game display identity without replacing the slug', async () => {
  const service = loadCatalogModule<typeof import('../../../services/playerSelectionService')>('services/playerSelectionService.ts', {
    'server-only': {},
    '../lib/prisma': { prisma: { player: { findMany: async () => [canonical] } } },
    '../lib/playerSelections': selections,
    '../mappers/mapDatabasePlayer': { calculateAge, mapPlayStyles },
    '../lib/selectedEaCatalog.server': { selectedEaPlayer: () => game, selectedRosterMembership: () => undefined, selectedEaCatalog: () => ({ edition: 'FC27' }) },
    './selectedGameStyles': { selectedGameStyles: () => [] },
    '../lib/futscoutPotential/read': { futscoutPotentialReadSelect: {}, readFutscoutPotential: () => ({ potential: 88 }) },
    './brandAssetReadService': { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) },
  })
  for (const limit of [2, selections.FAVORITES_LIMIT] as const) {
    const [result] = await service.getSelectedPlayers(['jogador'], limit)
    assert.equal(result.name, game.gameName)
    assert.equal(result.age, calculateAge(new Date(game.gameBirthDate)))
    assert.equal(result.slug, canonical.slug)
    assert.equal(result.goalkeeperAttributes, null)
  }
})
