import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {nativeProfile,nativePotentialIds} from '../../../lib/nativeFc27Profile.server'
import {bodyType1199} from '../../../lib/bodyTypes1199'
import {accelerate1199} from '../../../lib/accelerate1199'
import bodies from '../../../lib/bodyTypes1199Provisional.json'
import goalkeepers from '../../../lib/accelerateGoalkeepers1199.json'
import Quick from '../../../app/components/PlayerQuickProfile'
import type {Player} from '../../../types/player'
test('all 19258 identities have a body display and calculated accelerate, with exact birth guards',()=>{
 const ids=nativePotentialIds();assert.equal(ids.length,19258)
 for(const id of ids){const p=nativeProfile(id)!;assert(bodyType1199(p,'en'),id);assert(accelerate1199(p),id);assert.equal(bodyType1199({...p,dateOfBirth:'1900-01-01'},'en'),null);assert.equal(accelerate1199({...p,dateOfBirth:'1900-01-01'}),null)}
})
test('six external decisions retain native codes, per-player confidence and conflicting sources',()=>{
 assert.equal(bodies.players.length,6);assert.equal(new Set(bodies.players.map(r=>r.eaId)).size,6)
 for(const r of bodies.players){const b=bodyType1199(nativeProfile(r.eaId),'en')!;assert.equal(b.label,'Unique');assert.equal(b.code,r.nativeCode);assert.equal(b.provenance,'EXTERNAL_PROVISIONAL');assert(r.sources.length);assert(r.unresolvedDivergence);assert.equal(r.confidence,r.eaId==='232278'?'LOW':'MODERATE')}
 assert.equal(bodyType1199(nativeProfile('231747'),'en')?.provenance,'NATIVE_CODE_WITH_CROSS_VALIDATED_DICTIONARY')
})
test('2145 calculated goalkeeper results are identity bound and remain unconfirmed for native career',()=>{
 const counts={Controlled:0,Lengthy:0,Explosive:0};assert.equal(goalkeepers.players.length,2145);assert.equal(new Set(goalkeepers.players.map(r=>r[0])).size,2145)
 for(const row of goalkeepers.players){const p=nativeProfile(String(row[0]))!;assert(p.goalkeeperGeneralAttributes);const result=accelerate1199(p)!;counts[result.kind]++;assert.equal(result.goalkeeper,true);assert.equal(result.provenance,'FUTSCOUT_CALCULATED_NOT_NATIVE');assert.equal(result.nativeCareerApplicability,'UNKNOWN')}
 assert.deepEqual(counts,{Controlled:1872,Lengthy:273,Explosive:0})
 for(const [file,hash]of Object.entries({'lib/accelerate1199.json':'47e718fa1972e0b26031e2e99a23dff63f00a434356c447be2959a4eab484f3d','lib/bodyTypes1199.json':'bef177f9e25495cba25299dfdf0d4968058926ada8c54504480e95725250c4d8'}))assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'),hash)
})
test('PT/EN show provisional confidence, source links and goalkeeper caveat; Real stays unchanged',()=>{
 for(const locale of ['pt','en'] as const){const p={transferContext:'GAME',nativeGameProfile:nativeProfile('232278')} as Player;const h=renderToStaticMarkup(createElement(Quick,{locale,player:p}));assert(h.includes(locale==='pt'?'classificação externa provisória':'provisional external classification'));assert(h.includes(locale==='pt'?'baixa':'low'));assert(h.includes('https://www.fifacm.com/player/232278/santiago-mosquera'));assert(!h.includes(locale==='pt'?'dicionário validado':'validated dictionary'));
 const g={...p,nativeGameProfile:nativeProfile('192119')};const gh=renderToStaticMarkup(createElement(Quick,{locale,player:g}));assert(gh.includes('Lengthy'));assert(gh.includes(locale==='pt'?'motor do modo Career não confirmada':'Career Mode engine is unconfirmed'));const real=renderToStaticMarkup(createElement(Quick,{locale,player:{...g,transferContext:'REAL'}}));assert(!real.includes('AcceleRATE'));assert(!real.includes('1199'))}
})
