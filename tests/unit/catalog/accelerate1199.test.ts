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
test('lengthy boundaries abstain at disputed male heights, without hiding other controlled players',()=>{
 const a={height:185,agility:61,strength:65,acceleration:40}
 assert.equal(calculate(a),'Lengthy');assert.equal(calculate({...a,height:186}),'Lengthy')
 for(const height of [183,184]) assert.equal(calculate({...a,height}),null)
 assert.equal(calculate({...a,height:182}),'Controlled')
 for(const b of [{strength:64},{agility:62},{acceleration:39}]) assert.equal(calculate({...a,...b}),'Controlled')
 assert.equal(calculate({...a,height:184,strength:64}),'Controlled')
})
test('goalkeepers and invalid or absent input never receive a class',()=>{
 const a={height:185,agility:61,strength:65,acceleration:40}
 assert.equal(calculate({...a,goalkeeper:true}),null)
 for(const b of [{height:NaN},{height:0},{agility:0},{strength:100},{acceleration:undefined as unknown as number}])assert.equal(calculate({...a,...b}),null)
})
test('every released baseline row is identity-bound, unique and consensual',()=>{
 assert.equal(data.players.length,16404);assert.equal(new Set(data.players.map(r=>r[0])).size,16404)
 for(const r of data.players){const p=nativeProfile(String(r[0]));assert(p);assert.equal(r[1],p.dateOfBirth.slice(0,10));assert(accelerate1199(p));assert.equal(accelerate1199({...p,dateOfBirth:'1900-01-01'}),null)}
 assert.equal(accelerate1199(nativeProfile('207865')),null)
 assert.equal(accelerate1199(nativeProfile('192119')),null)
 assert.equal(accelerate1199(null),null)
})
test('Game explicitly labels the result as calculated in PT/EN and leaves Real unchanged',()=>{
 const p={name:'Jude',transferContext:'GAME',nativeGameProfile:nativeProfile('252371')} as Player
 for(const locale of ['pt','en'] as const){const game=renderToStaticMarkup(createElement(Quick,{locale,player:p}));assert(game.includes(locale==='pt'?'AcceleRATE (calculado)':'AcceleRATE (calculated)'));assert(game.includes(locale==='pt'?'não é uma leitura nativa':'not a native game reading'));const real=renderToStaticMarkup(createElement(Quick,{locale,player:{...p,transferContext:'REAL'}}));assert(!real.includes('AcceleRATE'))}
})

import flags from '../../../lib/officialGameFlags.json'
import {officialGameFlag} from '../../../lib/officialGameFlags'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
test('new native flags bind exact aliases, load intact, abstain on generic Chinese Taipei and stay out of Real',()=>{
 const Flag=loadCatalogModule<typeof import('../../../app/components/CountryFlag')>('app/components/CountryFlag.tsx',{}).default
 for(const [id,name] of [['135','São Tomé e Príncipe'],['215','New Caledonia'],['88','Puerto Rico']]){const row=flags.flags.find(x=>x.eaId===id);assert(row);assert.equal(officialGameFlag(name),row.src);assert.equal(createHash('sha256').update(fs.readFileSync('public'+row.src)).digest('hex'),row.sha256);for(const locale of ['pt','en'] as const){const game=renderToStaticMarkup(createElement(Flag,{locale,country:name,game:true}));assert(game.includes(row.src));const real=renderToStaticMarkup(createElement(Flag,{locale,country:name,game:false}));assert(!real.includes(row.src));}}
 assert.equal(officialGameFlag('Chinese Taipei'),undefined);
})
