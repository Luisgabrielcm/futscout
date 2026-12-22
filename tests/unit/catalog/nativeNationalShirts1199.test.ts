import { test } from 'node:test'
import assert from 'node:assert/strict'
import evidence from '../../../lib/nativeNationalShirts1199.json'
import { nativeNationalTeams1199, nativeNationalShirt1199 } from '../../../lib/nativeNationalShirts1199'
import type { JointTransferViews } from '../../../lib/jointTransferContexts'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import { mapDatabasePlayer } from '../../../mappers/mapDatabasePlayer'
import { catalogPlayer } from '../../fixtures/catalogPlayer'

const profile = { eaId: '225645', dateOfBirth: evidence.players['225645'].dateOfBirth }
test('all 192 national numbers are bounded, uniquely bound and restricted to the baseline identity', () => {
  assert.equal(Object.keys(evidence.players).length, 192)
  for (const [eaId, row] of Object.entries(evidence.players)) {
    const p = { eaId, dateOfBirth: row.dateOfBirth }
    assert.equal(new Set(row.nationalTeams.map(t => t.eaTeamId)).size, row.nationalTeams.length)
    for (const t of row.nationalTeams) {
      assert(t.eaTeamId !== '111592' && Number.isInteger(t.shirt) && t.shirt >= 1 && t.shirt <= 99)
      assert.equal(nativeNationalShirt1199(p, t.eaTeamId, null), t.shirt)
    }
    assert.equal(nativeNationalTeams1199({ ...p, dateOfBirth: '1900-01-01' }, null).length, 0)
  }
  assert.equal(nativeNationalShirt1199(profile, '1377', null), 10)
  assert.equal(nativeNationalShirt1199(profile, '111592', null), undefined)
  assert.equal(nativeNationalShirt1199(profile, '243', null), undefined)
})
test('existing memberships, empty known squads and different snapshots are never replaced', () => {
  const game = { displayContext: 'GAME', nationalTeams: [], evidence: { snapshot: { version: '1199', contentHash: evidence.source.snapshotHash } } } as unknown as NonNullable<JointTransferViews['game']>
  assert.equal(nativeNationalTeams1199(profile, game).length, 0)
  assert.equal(nativeNationalShirt1199(profile, '1377', game), undefined)
  const matching = { ...game, nationalTeams: [{ eaTeamId: '1377', name: 'Uruguay' }] }
  assert.equal(nativeNationalShirt1199(profile, '1377', matching), 10)
  const changed = { ...matching, fieldShirts: { version: 1 as const, eaPlayerId: profile.eaId, rosterVersion: '1200', snapshotHash: evidence.source.snapshotHash, snapshotId: 'other', club: [], national: [] } }
  assert.equal(nativeNationalShirt1199(profile, '1377', changed), undefined)
  assert.equal(nativeNationalShirt1199(profile, '1377', { ...matching, displayContext: 'FUTSCOUT_PROJECTED' }), undefined)
  assert.equal(nativeNationalShirt1199(undefined, '1377', null), undefined)
})
test('PT/EN show the recovered number only under national team and keep baseline notes out of the profile', () => {
  const Teams = loadCatalogModule<typeof import('../../../app/components/PlayerGameTeams')>('app/components/PlayerGameTeams.tsx', {}).default
  const player = mapDatabasePlayer(catalogPlayer({ externalId: '225645' }))
  player.club = null
  player.gameRosterMembership = 'NG_FA'
  for (const locale of ['pt','en'] as const) {
    const html = renderToStaticMarkup(createElement(Teams, { locale, player }))
    assert.match(html, /<dd>10<\/dd>/)
    assert.doesNotMatch(html, /1199|Elenco FC27|FC27 roster/)
    const national = html.indexOf(locale === 'pt' ? '<h3>Seleção</h3>' : '<h3>National team</h3>')
    assert(national > 0)
    assert(!html.slice(0, national).includes('<dd>10</dd>'))
    assert(html.slice(national).includes('<dd>10</dd>'))
    assert.equal(player.nativeGameProfile?.gameClubShirtNumber, null)
  }
})
