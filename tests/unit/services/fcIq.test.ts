import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as fcIq from '../../../lib/fcIq'
import { parsePlayerCatalogParams, playerCatalogQuery } from '../../../lib/playerCatalogParams'
import { Prisma } from '../../../app/generated/prisma/client'
import { potentialPageSql } from '../../../lib/futscoutPotential/catalog'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'

test('twenty exact observed codes are named; unobserved counterparts and ambiguous codes stay unresolved', () => {
  assert.equal(Object.keys(fcIq.FC_IQ_CODES).length, 20)
  assert.deepEqual(fcIq.decodeFcIq([6, 106]).roles.map(r => [r.position, r.name, r.familiarity]), [['LD', 'Ala atacante', '+'], ['LD', 'Ala atacante', '++']])
  assert.deepEqual(fcIq.decodeFcIq([1, 5, 14, 17, 19, 24, 0]).unresolved, [1, 5, 14, 17, 19, 24])
  assert.equal(fcIq.decodeFcIq([0, 0]).roles.length, 0)
  assert.throws(() => fcIq.decodeFcIq([200]), /INVALID/)
  assert.throws(() => fcIq.decodeFcIq(Array(10).fill(6)), /INVALID/)
})
test('field order and duplicates cannot change role meaning', () => {
  const normalize = (codes: number[]) => fcIq.decodeFcIq(codes).roles.map(r => JSON.stringify(r)).sort()
  assert.deepEqual(normalize([101, 6, 23, 43, 106, 112, 118, 132]), normalize([132, 118, 112, 106, 43, 23, 6, 101]))
  assert.equal(fcIq.decodeFcIq([6, 6, 0]).roles.length, 1)
})
test('FC IQ filters are explicit Game-only codes and survive canonical URLs', () => {
  assert.equal(parsePlayerCatalogParams({ fcIq: '106' }).fcIq, 106)
  assert.equal(parsePlayerCatalogParams({ fcIq: '139' }).fcIq, 139)
  assert.equal(parsePlayerCatalogParams({ fcIq: '5' }).fcIq, undefined)
  assert.equal(parsePlayerCatalogParams({ fcIq: '106', membershipContext: 'REAL' }).fcIq, undefined)
  assert.equal(parsePlayerCatalogParams({ fcIq: '106', economicContext: 'REAL' }).fcIq, undefined)
  assert.match(playerCatalogQuery({ fcIq: 106, search: 'test' }), /fcIq=106/)
})
test('derived value/potential filtering preserves ordinary club, league and search with FC IQ restriction', () => {
  const query = potentialPageSql({ fcIq: 106, search: 'example', league: 'premier', sort: 'value-asc' }, { clubId: 'club' }, undefined, undefined, Prisma.sql`p."externalId"=ANY(${['1']}::text[])`)
  assert(query.values.includes('club')); assert(query.values.includes('premier')); assert(query.values.includes('%example%'))
  assert.match(query.text, /externalId/)
})

function reader(enabled: boolean, confirmed: boolean, badHash = false) {
  let reads = 0
  const data = { edition: 'FC27', rosterVersion: '1199', sourceSha256: '1f9c086ea97c48273e78e330ff80eb0cb938cefc6edc94d2baed43f206788864',
    rows: Array.from({length:19258}, (_, i) => ({ eaId: String(i+1), birthDate: '2000-01-01', codes: i===0 ? [101, 5] : [] })) }
  const bytes = Buffer.from(JSON.stringify(data)), hash = createHash('sha256').update(bytes).digest('hex')
  const service = loadCatalogModule<typeof import('../../../services/fcIqRead.server')>('services/fcIqRead.server.ts', {
    'server-only': {}, 'node:fs': { statSync: () => ({isFile:()=>true,size:bytes.length}), readFileSync: () => { reads++; return bytes } },
    'node:path': path, 'node:crypto': { createHash }, '../lib/fcIq': fcIq,
  }, { process: { env: { FUTSCOUT_FCIQ_ENABLED: enabled?'1':'0', FUTSCOUT_FCIQ_EVIDENCE_CONTEXT_CONFIRMED: confirmed?'1':'0', FUTSCOUT_FCIQ_FILE: path.resolve('synthetic.json'), FUTSCOUT_FCIQ_SHA256: badHash?'0'.repeat(64):hash } } })
  return { service, reads: () => reads }
}
test('unconfirmed context, disabled feature and REAL return before opening an artifact', () => {
  for(const [enabled,confirmed] of [[false,false],[true,false]]) {
    const f=reader(enabled,confirmed); assert.equal(f.service.readFcIq({externalId:'1',dateOfBirth:new Date('2000-01-01')}),undefined);assert.equal(f.reads(),0)
  }
  const f=reader(true,true);assert.equal(f.service.readFcIq({externalId:'1',dateOfBirth:new Date('2000-01-01')},'REAL'),undefined);assert.equal(f.reads(),0)
})
test('hash, exact edition roster and EA identity/date gate the Game projection, without mutating source', () => {
  const f=reader(true,true),player={externalId:'1',dateOfBirth:new Date('2000-01-01')}
  assert.equal(f.service.readFcIq(player)?.roles[0].name,'Goleiro')
  assert.deepEqual(Array.from(f.service.readFcIq(player)!.unresolved),[5]);assert.equal(f.reads(),1)
  assert.equal(f.service.readFcIq({...player,dateOfBirth:new Date('2001-01-01')}),undefined)
  assert.equal(f.service.readFcIq({...player,externalId:'999999'}),undefined)
  assert.throws(()=>reader(true,true,true).service.readFcIq(player),/HASH/)
})
test('profile presentation keeps unknown roles distinct and labels the transcription provenance', () => {
  const component=loadCatalogModule<typeof import('../../../app/components/PlayerFcIq')>('app/components/PlayerFcIq.tsx',{})
  const html=renderToStaticMarkup(createElement(component.default,{roles:fcIq.decodeFcIq([106,5]).roles,unresolved:1}))
  assert.match(html,/Ala atacante \+\+/);assert.match(html,/transcrição visual/);assert.match(html,/1 códigos/)
  assert.doesNotMatch(html,/Defesa|Sai jogando/)
})

test('new Xbox intersections resolve Darder, Damsgaard and Pacho without slot order; Adam and Archie remain partial', () => {
  assert.deepEqual(fcIq.decodeFcIq([49,30,39,31,18]).roles.map(r=>r.name).sort(),['Armador','Box-to-box','Corta pra dentro','Corta pra dentro','Volante oportunista'].sort())
  assert.deepEqual(fcIq.decodeFcIq([29,20,31]).roles.map(r=>r.name),['Armador aberto','Armador recuado','Armador'])
  assert.deepEqual(fcIq.decodeFcIq([11,112]).roles.map(r=>r.familiarity),['+','++'])
  assert.deepEqual(fcIq.decodeFcIq([24,5]).unresolved,[24,5])
  assert.equal(fcIq.decodeFcIq([5,11,19,14,17,24]).roles.length,1)
})
test('focus options are observed availability, never the assigned focus or an inferred counterpart', () => {
  const result=fcIq.decodeFcIq([18,118,31,112])
  assert.deepEqual(result.roles[0].availableFocuses,['Equilibrado','Roubada de bola'])
  assert.equal(result.roles[1].availableFocuses,undefined)
  assert(result.roles.every(r=>r.assignedFocus===null))
  const component=loadCatalogModule<typeof import('../../../app/components/PlayerFcIq')>('app/components/PlayerFcIq.tsx',{})
  const html=renderToStaticMarkup(createElement(component.default,{roles:result.roles}))
  assert.match(html,/Focos disponíveis/);assert.match(html,/Foco atribuído: não informado/)
})
