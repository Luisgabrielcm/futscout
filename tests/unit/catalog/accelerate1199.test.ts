import test from 'node:test'
import assert from 'node:assert/strict'
import {calculateAccelerateConsensus as calculate,accelerate1199} from '../../../lib/accelerate1199'
import data from '../../../lib/accelerate1199.json'
import {nativeProfile} from '../../../lib/nativeFc27Profile.server'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import Quick from '../../../app/components/PlayerQuickProfile'
import type {Player} from '../../../types/player'
test('exact explosive boundaries and one-step perturbations',()=>{
 const a={height:182,agility:65,strength:55,acceleration:80}
 assert.equal(calculate(a),'Explosive')
 for(const b of [{height:183},{agility:64},{strength:56},{acceleration:79}]) assert.equal(calculate({...a,...b}),'Controlled')
})
test('lengthy uses the corroborated 185cm male limit with inclusive operators',()=>{
 const a={height:185,agility:61,strength:65,acceleration:40}
 assert.equal(calculate(a),'Lengthy');assert.equal(calculate({...a,height:186}),'Lengthy')
 for(const height of [183,184]) assert.equal(calculate({...a,height}),'Controlled')
 assert.equal(calculate({...a,height:182}),'Controlled')
 for(const b of [{strength:64},{agility:62},{acceleration:39}]) assert.equal(calculate({...a,...b}),'Controlled')
 assert.equal(calculate({...a,height:184,strength:64}),'Controlled')
})
test('goalkeepers use the authorized calculation; invalid input never receives a class',()=>{
 const a={height:185,agility:61,strength:65,acceleration:40}
 assert.equal(calculate({...a,goalkeeper:true}),'Lengthy')
 for(const b of [{height:NaN},{height:0},{agility:0},{strength:100},{acceleration:undefined as unknown as number}])assert.equal(calculate({...a,...b}),null)
})
test('every released baseline row is identity-bound and unique',()=>{
 assert.equal(data.players.length,17113);assert.equal(new Set(data.players.map(r=>r[0])).size,17113)
 for(const r of data.players){const p=nativeProfile(String(r[0]));assert(p);assert.equal(r[1],p.dateOfBirth.slice(0,10));assert(accelerate1199(p));assert.equal(accelerate1199({...p,dateOfBirth:'1900-01-01'}),null)}
 assert.equal(accelerate1199(nativeProfile('207865'))?.kind,'Controlled')
 assert.equal(accelerate1199(nativeProfile('192119'))?.kind,'Lengthy')
 assert.equal(accelerate1199(null),null)
})
test('Game explicitly labels the result as calculated in PT/EN and leaves Real unchanged',()=>{
 const p={name:'Jude',transferContext:'GAME',nativeGameProfile:nativeProfile('252371')} as Player
 for(const locale of ['pt','en'] as const){const game=renderToStaticMarkup(createElement(Quick,{locale,player:p}));assert(game.includes(locale==='pt'?'AcceleRATE (calculado)':'AcceleRATE (calculated)'));assert(!game.includes(locale==='pt'?'não é uma leitura nativa':'not a native game reading'));assert(!game.includes(locale==='pt'?'regras documentadas':'documented rules'));assert(!game.includes(locale==='pt'?'consensuais':'consensus published rules'));const real=renderToStaticMarkup(createElement(Quick,{locale,player:{...p,transferContext:'REAL'}}));assert(!real.includes('AcceleRATE'))}
})

import flags from '../../../lib/officialGameFlags.json'
import {officialGameFlag} from '../../../lib/officialGameFlags'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
test('new native flags bind exact aliases, load intact, use authorized sporting Chinese Taipei and stay out of Real',()=>{
 const Flag=loadCatalogModule<typeof import('../../../app/components/CountryFlag')>('app/components/CountryFlag.tsx',{}).default
 for(const [id,name] of [['135','São Tomé e Príncipe'],['215','New Caledonia'],['88','Puerto Rico']]){const row=flags.flags.find(x=>x.eaId===id);assert(row);assert.equal(officialGameFlag(name),row.src);assert.equal(createHash('sha256').update(fs.readFileSync('public'+row.src)).digest('hex'),row.sha256);for(const locale of ['pt','en'] as const){const game=renderToStaticMarkup(createElement(Flag,{locale,country:name,game:true}));assert(game.includes(row.src));const real=renderToStaticMarkup(createElement(Flag,{locale,country:name,game:false}));assert(!real.includes(row.src));}}
 assert.equal(officialGameFlag('Chinese Taipei'),'/game-flags/chinese-taipei-sporting.svg');
})

 test('the 709 added rows are controlled; the 16,404 previous results remain unchanged',()=>{
 assert.equal(data.players.length,17113);const counts={Controlled:0,Explosive:0,Lengthy:0};
 for(const [index,r]of data.players.entries()){const result=calculate({height:Number(r[2]),agility:Number(r[3]),strength:Number(r[4]),acceleration:Number(r[5])});assert(result);counts[result]++;if(index>=16404){assert([183,184].includes(Number(r[2])));assert.equal(result,'Controlled')}}
 assert.deepEqual(counts,{Controlled:11402,Explosive:1624,Lengthy:4087});
 })
