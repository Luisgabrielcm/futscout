import assert from 'node:assert/strict'
import test from 'node:test'
import { Prisma } from '../../../app/generated/prisma/client'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import { catalogPlayer } from '../../fixtures/catalogPlayer'
import * as styles from '../../../lib/playStyleSnapshot'

const owner = { id: 'exact-owner', externalId: '239085', dateOfBirth: new Date('2000-07-21T00:00:00Z') }
const selected = (p: {id?: string; externalId?: string | null; dateOfBirth?: Date | null}) =>
  p.id === owner.id && p.externalId === owner.externalId && p.dateOfBirth?.toISOString() === owner.dateOfBirth.toISOString()
    ? { overall: 91 } : null

test('EA-labelled OVR uses the exact selected owner in either context without changing Real identity', () => {
  const mapper = loadCatalogModule<typeof import('../../../mappers/mapDatabasePlayer')>('mappers/mapDatabasePlayer.ts', {
    '../lib/selectedEaCatalog.server': { selectedEaPlayer: selected },
    '../lib/nativeFc27Profile.server': { nativeProfile: () => null },
    '../lib/playStyleSnapshot': styles,
  })
  const row = catalogPlayer({ ...owner, name: 'Real identity', officialOverall: 90, position: 'MC', nationality: 'Norway' })
  for (const context of ['GAME', 'REAL'] as const) {
    const p = mapper.mapDatabasePlayer(row, context)
    assert.equal(p.baseOverall, 91)
    assert.equal(p.name, row.name)
    assert.equal(p.position, 'MC')
    assert.equal(p.nationality, row.nationality)
    assert.equal(p.nativeGameProfile, null)
  }
  for (const changed of [{id:'different-owner'}, {externalId:'different-ea-id'}, {dateOfBirth:new Date('2001-07-21Z')}])
    assert.equal(mapper.mapDatabasePlayer({...row,...changed}, 'REAL').baseOverall, 90)
  assert.equal(row.officialOverall, 90)
})

test('EA potential receives the original owner identity in Real as well as Game', () => {
  const seen: unknown[] = []
  const reader = loadCatalogModule<typeof import('../../../lib/futscoutPotential/read')>('lib/futscoutPotential/read.ts', {
    '../nativeFc27Profile.server': { nativeProfile: (_id: string, identity: unknown) => { seen.push(identity); return {eaPotential:93} } },
  })
  const p = {...owner,potential:88}
  assert.equal(reader.readFutscoutPotential(p, 'GAME').potential, 93)
  assert.equal(reader.readFutscoutPotential(p, 'REAL').potential, 93)
  assert.equal(seen[0], p); assert.equal(seen[1], p)
  assert.equal(p.potential, 88)
})

test('a proven potential does not depend on unrelated weight or reputation availability', () => {
  const reader = loadCatalogModule<typeof import('../../../lib/futscoutPotential/read')>('lib/futscoutPotential/read.ts', {
    '../nativeFc27Profile.server': { nativeProfile: () => null },
    '../selectedEaCatalog.server': { selectedEaPlayer: (p: typeof owner) => selected(p) ? {potential:93} : null },
  })
  for (const context of ['GAME','REAL'] as const) {
    assert.equal(reader.readFutscoutPotential({...owner,potential:88},context).potential,93)
    assert.equal(reader.readFutscoutPotential({...owner,id:'other',potential:88},context).potential,88)
  }
})

test('Real SQL filters and sorts EA ratings but keeps Real names, dates, positions, clubs and participation', () => {
  const selection = {players:{'239085':{playerId:owner.id,birthDate:'2000-07-21',available:true,overall:91,potential:93,
    position:'ATA',positions:['ATA'],club:{eaId:'10'},gameName:'Game name',gameNationality:'Game nationality',gameBirthDate:'1999-01-01'}}}
  const catalog = loadCatalogModule<typeof import('../../../lib/futscoutPotential/catalog')>('lib/futscoutPotential/catalog.ts', {
    '../../app/generated/prisma/client':{Prisma},
    '../selectedEaCatalog.server':{selectedEaCatalog:()=>selection},
    '../indexedCatalogueRead':{indexedCatalogueReadsEnabled:()=>false},
    '../nativeFc27Profile.server':{nativePotentialJson:()=> '[]',nativePotentialIds:()=>[]},
    '../economicData/catalog':{marketValueSql:Prisma.sql`NULL::bigint`},
    '../nationalitySearch':{nationalitySearchAliases:()=>[]},
    '../../services/selectedGameStyles':{selectedGameStylePlayers:()=>[]},
    '../realEconomicGameFallback':{gameMarketReferenceEur:()=>undefined},
  })
  const query = catalog.potentialPageSql({membershipContext:'REAL',minOverall:91,minPotential:93,position:'MC',sort:'potential-desc'}, {publicSearch:true})
  assert.match(query.sql,/COALESCE\(sel\.overall,p\."officialOverall"\)/)
  assert.match(query.sql,/COALESCE\(sel\.potential,/)
  assert.match(query.sql,/sel\."eaId"=p\."externalId" AND sel\."playerId"=p\.id AND sel\.birth=p\."dateOfBirth"::date/)
  assert.match(query.sql,/p\.name AS name/)
  assert.match(query.sql,/p\."dateOfBirth" AS "dateOfBirth"/)
  assert.match(query.sql,/p\.position AS position/)
  assert.match(query.sql,/LEFT JOIN "Club" c ON c\.id=p\."clubId"/)
  assert.doesNotMatch(query.sql,/COALESCE\(sel\."gameName"|COALESCE\(sel\."gameBirth"|LEFT JOIN "Club" sc|sel\.available IS DISTINCT FROM false/)
  assert(query.values.includes(91));assert(query.values.includes(93));assert(query.values.includes('MC'))
})
