import assert from 'node:assert/strict'
import { test } from 'node:test'
import fs from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { nativeProfile, nativePotentialIds, nativePotentialJson } from '../../../lib/nativeFc27Profile.server'
import { nativeGoalkeeperGroups, nativeShirtNumber, profileBirthDate } from '../../../lib/nativeFc27Profile'
import { readFutscoutPotential } from '../../../lib/futscoutPotential/read'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import { catalogPlayer } from '../../fixtures/catalogPlayer'
import { mapDatabasePlayer } from '../../../mappers/mapDatabasePlayer'
import { FC_IQ_CODES } from '../../../lib/fcIq'

test('all 19258 native references are unique, bounded and consistent with filtering', () => {
  const ids = nativePotentialIds()
  assert.equal(ids.length, 19258); assert.equal(new Set(ids).size, ids.length)
  assert.equal(JSON.parse(nativePotentialJson()).length, ids.length)
  const filtered = new Set(nativePotentialIds(85, 94))
  for (const id of ids) {
    const p = nativeProfile(id)!
    assert.equal(filtered.has(id), p.eaPotential >= 85 && p.eaPotential <= 94)
    const input = Object.freeze({ externalId: id, potential: 1 })
    assert.equal(readFutscoutPotential(input).potential, p.eaPotential)
    assert.equal(input.potential, 1)
  }
  assert.equal(nativeProfile('231747')?.eaPotential, 94)
  assert.equal(nativeProfile('not-an-ea-id'), null)
})

test('all 2145 keepers expose exactly 29 native individual scores without aggregates', () => {
  let count = 0
  for (const id of nativePotentialIds()) {
    const a = nativeProfile(id)?.goalkeeperGeneralAttributes
    if (!a) continue
    count++
    const groups = nativeGoalkeeperGroups(a)
    const values = Object.values(groups).flatMap(g => Object.values(g))
    assert.equal(values.length, 29)
    assert(values.every(v => Number.isInteger(v) && v >= 0 && v <= 99))
    assert(Object.values(groups).every(g => !('overall' in g)))
  }
  assert.equal(count, 2145)
  assert.equal(nativeGoalkeeperGroups(nativeProfile('192119')!.goalkeeperGeneralAttributes!).pace.acceleration, 42)
})

test('shirt number is only available for the matching club; canonical birth dates retain UTC', () => {
  const p = nativeProfile('231747')!
  assert.equal(nativeShirtNumber(p, '243'), 10)
  assert.equal(nativeShirtNumber(p, '999'), null)
  assert.equal(nativeShirtNumber(p, null), null)
  assert.equal(profileBirthDate('1998-12-20', 'pt'), '20/12/1998')
  assert.equal(profileBirthDate('1998-12-20', 'en'), '20/12/1998')
  assert.equal(profileBirthDate('2026-02-31', 'pt'), null)
  const all = nativePotentialIds().map(id => nativeProfile(id)!)
  assert.equal(all.filter(p => p.gameClubShirtNumber !== null).length, 19066)
  assert.equal(all.filter(p => p.gameClubShirtNumber === null).length, 192)
})

test('PT/EN profiles expose validated facts and focus options without trainer assignment', () => {
  const Facts = loadCatalogModule<typeof import('../../../app/components/PlayerQuickProfile')>('app/components/PlayerQuickProfile.tsx', {}).default
  const Roles = loadCatalogModule<typeof import('../../../app/components/PlayerFcIq')>('app/components/PlayerFcIq.tsx', {}).default
  const player = mapDatabasePlayer(catalogPlayer({ externalId: '231747', dateOfBirth: new Date('1998-12-20T00:00:00Z') }))
  player.club = { eaId: '243', name: 'Real Madrid', imageUrl: null }
  for (const locale of ['pt','en'] as const) {
    const html = renderToStaticMarkup(createElement(Facts, { locale, player }))
    assert(html.includes('20/12/1998')); assert(html.includes('81 kg')); assert(html.includes('5/5'))
    const role = { code: 18, ...FC_IQ_CODES[18], assignedFocus: null, evidence: 'USER_TRANSCRIBED_VISUAL' as const, rosterVersion: '1199' as const }
    const roles = renderToStaticMarkup(createElement(Roles, { locale, roles: [role] }))
    assert(roles.includes(locale === 'pt' ? 'Roubada de bola' : 'Ball-Winning'))
    assert(roles.includes(locale === 'pt' ? 'não indicam' : 'do not identify'))
  }
})

test('new dataset is restricted to profile data, retaining all published economic modules', () => {
  const data = JSON.parse(fs.readFileSync('private/native-profile/1199.json','utf8'))
  const forbidden = ['wage','salary','marketValue','contract','releaseclause','releaseClause']
  assert(Object.values(data.players).every(p => forbidden.every(k => !(k in (p as object)))))
})

test('club shirt is extended in the existing club section and never duplicated among personal facts', () => {
  const Teams = loadCatalogModule<typeof import('../../../app/components/PlayerGameTeams')>('app/components/PlayerGameTeams.tsx',{}).default
  const Facts = loadCatalogModule<typeof import('../../../app/components/PlayerQuickProfile')>('app/components/PlayerQuickProfile.tsx',{}).default
  const player = mapDatabasePlayer(catalogPlayer({ externalId:'231747' }))
  player.club = { eaId:'243', name:'Real Madrid', imageUrl:null }
  const html = renderToStaticMarkup(createElement(Teams,{locale:'pt',player}))
  assert.match(html,/<dt>Camisa<\/dt><dd>10<\/dd>/)
  const facts = renderToStaticMarkup(createElement(Facts,{locale:'pt',player}))
  assert.doesNotMatch(facts,/Camisa|Shirt/)
  player.club.eaId = '999'
  const otherClub = renderToStaticMarkup(createElement(Teams,{locale:'pt',player}))
  assert.doesNotMatch(otherClub,/<dt>Camisa<\/dt><dd>10<\/dd>/)
})
