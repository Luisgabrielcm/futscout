import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as fcIq from '../../../lib/fcIq'
import { parsePlayerCatalogParams, playerCatalogQuery } from '../../../lib/playerCatalogParams'
import { Prisma } from '../../../app/generated/prisma/client'
import { potentialPageSql } from '../../../lib/futscoutPotential/catalog'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'

test('48 independently transcribed player sets uniquely identify 49 families and all 92 observed raw codes', () => {
  const observations = JSON.parse(readFileSync(new URL('../../fixtures/fcIqVisual20261207.json', import.meta.url), 'utf8')) as { eaId: string; codes: number[]; observed: [string,string,number][] }[]
  assert.equal(observations.length,48)
  const domains=new Map<string,Set<number>>()
  for(const p of observations)for(const[position,name,level]of p.observed){
    const key=position+':'+name,candidates=p.codes.filter(c=>level===2?c>100:c<50).map(c=>c>100?c-100:c),prior=domains.get(key)
    domains.set(key,new Set(prior?[...prior].filter(c=>candidates.includes(c)):candidates))
    assert(fcIq.decodeFcIq(p.codes).roles.some(r=>r.position===position&&r.name===name&&r.familiarity===(level===2?'++':'+')),p.eaId+':'+key)
    assert.deepEqual(fcIq.decodeFcIq(p.codes).unresolved,[])
  }
  assert.equal(domains.size,49)
  const keys=[...domains.keys()].sort((a,b)=>domains.get(a)!.size-domains.get(b)!.size)
  let solutions=0,nodes=0
  const support=new Map(keys.map(k=>[k,new Set<number>()]))
  function solve(i:number,used:Set<number>,assignment:Map<string,number>){
    assert(++nodes<100000,'CONSTRAINT_BUDGET')
    if(i===keys.length){solutions++;for(const[k,c]of assignment)support.get(k)!.add(c);return}
    const key=keys[i];for(const code of domains.get(key)!)if(!used.has(code)){used.add(code);assignment.set(key,code);solve(i+1,used,assignment);used.delete(code);assignment.delete(key)}
  }
  solve(0,new Set(),new Map());assert.equal(solutions,1)
  for(const[code,role]of Object.entries(fcIq.FC_IQ_CODES))assert(support.get(role.position+':'+role.name)!.has(Number(code)>100?Number(code)-100:Number(code)))
})

test('92 observed codes are named; unused counterparts remain unresolved', () => {
  assert.equal(Object.keys(fcIq.FC_IQ_CODES).length, 92)
  assert.deepEqual(fcIq.decodeFcIq([6, 106]).roles.map(r => [r.position, r.name, r.familiarity]), [['LD', 'Ala atacante', '+'], ['LD', 'Ala atacante', '++']])
  assert.deepEqual(fcIq.decodeFcIq([107, 115, 119, 122, 123, 133, 0]).unresolved, [107, 115, 119, 122, 123, 133])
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
  assert.equal(parsePlayerCatalogParams({ fcIq: '5' }).fcIq, 5)
  assert.equal(parsePlayerCatalogParams({ fcIq: '107' }).fcIq, undefined)
  assert.equal(parsePlayerCatalogParams({ fcIq: '106', membershipContext: 'REAL' }).fcIq, undefined)
  assert.equal(parsePlayerCatalogParams({ fcIq: '106', economicContext: 'REAL' }).fcIq, undefined)
  assert.match(playerCatalogQuery({ fcIq: 106, search: 'test' }), /fcIq=106/)
})
test('role navigation expands confirmed levels for the exact position and preserves Real catalog context', () => {
  assert.deepEqual(fcIq.fcIqMatchingCodes(106, 'normal'), [6, 106])
  assert.deepEqual(fcIq.fcIqMatchingCodes(6, 'plus'), [6, 106])
  assert.deepEqual(fcIq.fcIqMatchingCodes(6, 'plusplus'), [106])
  assert.deepEqual(fcIq.fcIqMatchingCodes(7, 'plusplus'), [])
  assert.deepEqual(fcIq.fcIqMatchingCodes(0, 'normal'), [])
  const filters = { fcIq: 106, fcIqLevel: 'plus', position: 'LD', clubState: 'FREE_AGENT', sort: 'age-desc', membershipContext: 'REAL' }
  const query = new URLSearchParams(playerCatalogQuery(filters))
  for (const [key, value] of Object.entries(filters)) assert.equal(query.get(key), String(value))
  assert.equal(parsePlayerCatalogParams({ fcIq: 107, fcIqLevel: 'normal' }).fcIqLevel, undefined)
})

test('derived value/potential filtering preserves ordinary club, league and search with FC IQ restriction', () => {
  const query = potentialPageSql({ fcIq: 106, search: 'example', league: 'premier', sort: 'value-asc' }, { clubId: 'club' }, undefined, undefined, Prisma.sql`p."externalId"=ANY(${['1']}::text[])`)
  assert(query.values.includes('club')); assert(query.values.includes('premier')); assert(query.values.includes('% example%'))
  assert.match(query.text, /externalId/)
})

function reader(enabled: boolean, confirmed: boolean, badHash = false, rowOverride: Record<string,unknown> = {}) {
  let reads = 0
  const data = { edition: 'FC27', rosterVersion: '1199', sourceSha256: '1f9c086ea97c48273e78e330ff80eb0cb938cefc6edc94d2baed43f206788864',
    rows: Array.from({length:19258}, (_, i) => ({ eaId: String(i+1), birthDate: '2000-01-01', codes: i===0 ? [101, 107] : [], ...(i===0?rowOverride:{}) })) }
  const bytes = Buffer.from(JSON.stringify(data)), hash = createHash('sha256').update(bytes).digest('hex')
  const service = loadCatalogModule<typeof import('../../../services/fcIqRead.server')>('services/fcIqRead.server.ts', {
    'server-only': {}, 'node:fs': { statSync: () => ({isFile:()=>true,size:bytes.length}), readFileSync: () => { reads++; return bytes } },
    'node:path': path, 'node:crypto': { createHash }, '../lib/fcIq': fcIq,
  }, { process: { env: { FUTSCOUT_FCIQ_ENABLED: enabled?'1':'0', FUTSCOUT_FCIQ_EVIDENCE_CONTEXT_CONFIRMED: confirmed?'1':'0', FUTSCOUT_FCIQ_FILE: path.resolve('synthetic.json'), FUTSCOUT_FCIQ_SHA256: badHash?'0'.repeat(64):hash } } })
  return { service, reads: () => reads }
}
test('unconfirmed context, disabled feature and REAL return before opening an artifact', () => {
  for(const [enabled,confirmed] of [[false,false],[true,false]]) {
    const f=reader(enabled,confirmed); assert.equal(f.service.readFcIq({externalId:'1',dateOfBirth:new Date('2000-01-01')})?.status,'UNAVAILABLE');assert.equal(f.reads(),0)
  }
  const f=reader(true,true);assert.equal(f.service.readFcIq({externalId:'1',dateOfBirth:new Date('2000-01-01')},'REAL'),undefined);assert.equal(f.reads(),0)
})
test('hash, exact edition roster and EA identity/date gate the Game projection, without mutating source', () => {
  const f=reader(true,true),player={externalId:'1',dateOfBirth:new Date('2000-01-01')}
  assert.equal(f.service.readFcIq(player)?.roles[0].name,'Goleiro')
  assert.deepEqual(Array.from(f.service.readFcIq(player)!.unresolved),[107]);assert.equal(f.reads(),1)
  assert.equal(f.service.readFcIq({...player,dateOfBirth:new Date('2001-01-01')})?.status,'WITHHELD_CONFLICT')
  assert.equal(f.service.readFcIq({...player,externalId:'999999'})?.status,'UNAVAILABLE')
  assert.equal(reader(true,true,true).service.readFcIq(player)?.status,'UNAVAILABLE')
})
test('profile presentation shows only known role names and colored familiarity', () => {
  const component=loadCatalogModule<typeof import('../../../app/components/PlayerFcIq')>('app/components/PlayerFcIq.tsx',{})
  const html=renderToStaticMarkup(createElement(component.default,{roles:fcIq.decodeFcIq([106,107]).roles}))
  assert.match(html,/Ala atacante<\/a>/);assert.match(html,/fcIqLevel=plusplus[^>]*><strong>\+\+/);assert.doesNotMatch(html,/transcrição visual|códigos/)
  assert.doesNotMatch(html,/Defesa|Sai jogando/)
})

test('Xbox intersections resolve old ambiguities without slot order, including Adam and Archie', () => {
  assert.deepEqual(fcIq.decodeFcIq([49,30,39,31,18]).roles.map(r=>r.name).sort(),['Armador','Box-to-box','Corta pra dentro','Corta pra dentro','Volante oportunista'].sort())
  assert.deepEqual(fcIq.decodeFcIq([29,20,31]).roles.map(r=>r.name),['Armador aberto','Armador recuado','Armador'])
  assert.deepEqual(fcIq.decodeFcIq([11,112]).roles.map(r=>r.familiarity),['+','++'])
  assert.deepEqual(fcIq.decodeFcIq([24,5]).roles.map(r=>[r.position,r.name]),[['MD','Meia aberto'],['LD','Ala']])
  assert.equal(fcIq.decodeFcIq([5,11,19,14,17,24]).roles.length,6)
  assert.deepEqual(fcIq.decodeFcIq([14,17,19]).roles.map(r=>[r.position,r.name]),[['VOL','Contenção'],['VOL','Meia pelas laterais'],['MC','Contenção']])
})
test('focus options retain availability provenance, never the assigned trainer focus', () => {
  const result=fcIq.decodeFcIq([18,118,31,112])
  assert.deepEqual(result.roles[0].availableFocuses,['Equilibrado','Roubada de bola'])
  assert.deepEqual(result.roles[1].availableFocuses,['Equilibrado','Roubada de bola'])
  assert.deepEqual(fcIq.decodeFcIq([101]).roles[0].availableFocuses,['Defesa','Equilibrado'])
  assert.equal(fcIq.decodeFcIq([101]).roles[0].focusEvidence,'NATIVE_ENUM_LOCALIZATION_CORROBORATED')
  assert(result.roles.every(r=>r.assignedFocus===null))
  const component=loadCatalogModule<typeof import('../../../app/components/PlayerFcIq')>('app/components/PlayerFcIq.tsx',{})
  const html=renderToStaticMarkup(createElement(component.default,{roles:result.roles}))
  assert.match(html,/Focos disponíveis: Equilibrado/)
  assert.doesNotMatch(html,/Foco atribuído:/);assert.match(html,/gameRoleFamiliarity/)
})

test('previously approved exception accepts only its exact EA ID/source/canonical date pair and never changes the player',()=>{
  const proof={canonicalBirthDate:'2000-01-02',sourceBirthDate:'2000-01-01',evidenceRef:'a'.repeat(64)}
  const f=reader(true,true,false,{identityException:proof}),player={externalId:'1',dateOfBirth:new Date('2000-01-02')},before=player.dateOfBirth.toISOString()
  assert.equal(f.service.readFcIq(player)?.status,'SPECIALIZED')
  assert.equal(f.service.readFcIq({...player,dateOfBirth:new Date('2000-01-03')})?.status,'WITHHELD_CONFLICT')
  assert.equal(f.service.readFcIq({...player,externalId:'2'})?.status,'WITHHELD_CONFLICT')
  assert.equal(player.dateOfBirth.toISOString(),before)
  assert.equal(f.service.fcIqFilterIds(101,'GAME').includes('1'),true)
  assert.equal(f.service.readFcIq(player,'REAL'),undefined)
  for(const invalid of [{...proof,sourceBirthDate:'1999-01-01'},{...proof,canonicalBirthDate:'2000-02-31'},{...proof,evidenceRef:'unapproved'}])assert.equal(reader(true,true,false,{identityException:invalid}).service.readFcIq(player)?.status,'UNAVAILABLE')
})

test('all zero slots, unknown codes, absent evidence and identity conflict have distinct states',()=>{
  const player={externalId:'1',dateOfBirth:new Date('2000-01-01')}
  assert.equal(reader(true,true,false,{codes:[0,0,0,0,0,0,0,0,0]}).service.readFcIq(player)?.status,'NO_SPECIALIZATION')
  assert.equal(reader(true,true,false,{codes:[107]}).service.readFcIq(player)?.status,'UNAVAILABLE')
  assert.equal(reader(true,true).service.readFcIq({externalId:'1'})?.status,'UNAVAILABLE')
  assert.equal(reader(true,true).service.readFcIq({...player,dateOfBirth:new Date('1990-01-01')})?.status,'WITHHELD_CONFLICT')
  const component=loadCatalogModule<typeof import('../../../app/components/PlayerFcIq')>('app/components/PlayerFcIq.tsx',{})
  for(const locale of ['pt','en'] as const)for(const status of ['SPECIALIZED','NO_SPECIALIZATION','UNAVAILABLE','WITHHELD_CONFLICT'] as const){
    const html=renderToStaticMarkup(createElement(component.default,{locale,view:{status,roles:status==='SPECIALIZED'?fcIq.decodeFcIq([106]).roles:[],unresolved:[]}}))
    assert.match(html,locale === 'pt' ? /<h2>Funções<\/h2>/ : /<h2>Roles<\/h2>/);assert.equal(html.includes("gameRoleFamiliarity"), status === "SPECIALIZED")

  }
  assert.doesNotMatch(renderToStaticMarkup(createElement(component.default,{})),/<li>/)
  assert.doesNotMatch(renderToStaticMarkup(createElement(component.default,{view:{status:'WITHHELD_CONFLICT',roles:fcIq.decodeFcIq([106]).roles,unresolved:[]}})),/Ala atacante/)
})
