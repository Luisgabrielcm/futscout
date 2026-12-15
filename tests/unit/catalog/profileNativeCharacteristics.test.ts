import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {bodyType1199} from '../../../lib/bodyTypes1199'
import bodies from '../../../lib/bodyTypes1199.json'
import {gameLeagueAlternative} from '../../../lib/gameLeagueAlternatives'
import logos from '../../../lib/gameLeagueAlternatives.json'
import {nativeProfile} from '../../../lib/nativeFc27Profile.server'
import Quick from '../../../app/components/PlayerQuickProfile'
import type {Player} from '../../../types/player'
test('all body rows bind uniquely to the validated native identity; code7 is corroborated and unmapped codes abstain',()=>{
 assert.equal(bodies.players.length,19150);assert.equal(new Set(bodies.players.map(x=>x[0])).size,19150)
 for(const row of bodies.players){const p=nativeProfile(String(row[0]));assert(p);assert.equal(bodyType1199(p,'en')?.code,Number(row[2]));assert.equal(bodyType1199({...p,dateOfBirth:'1900-01-01'},'en'),null)}
 assert.equal(bodyType1199(nativeProfile('241852'),'pt')?.code,7)
 assert.equal(bodyType1199(nativeProfile('231747'),'pt')?.label,'Personalizado')
 assert.equal(bodyType1199(nativeProfile('239015'),'pt'),null)
})
test('Game shows interpreted body with provenance in PT/EN; Real preserves its existing fields',()=>{
 const p={name:'Jude Bellingham',transferContext:'GAME',nativeGameProfile:nativeProfile('252371')} as Player
 for(const locale of ['pt','en'] as const){const game=renderToStaticMarkup(createElement(Quick,{locale,player:p}));assert(game.includes(locale==='pt'?'Tipo físico':'Body type'));assert(game.includes('dicionário')||game.includes('dictionary'));const real=renderToStaticMarkup(createElement(Quick,{locale,player:{...p,transferContext:'REAL'}}));assert(!real.includes(locale==='pt'?'Tipo físico':'Body type'));assert(!real.includes('1199'))}
})
test('league alternatives use exact IDs and never replace existing or different competition references',()=>{
 assert.equal(logos.length,8)
 for(const row of logos){assert.equal(gameLeagueAlternative(row.leagueId)?.src,row.src);assert.equal(gameLeagueAlternative(row.leagueId,true),undefined);const bytes=fs.readFileSync('public'+row.src);assert.equal(bytes.subarray(1,4).toString(),'PNG')}
 assert.equal(gameLeagueAlternative('1003'),undefined);assert.equal(gameLeagueAlternative('76'),undefined);assert.equal(gameLeagueAlternative('Liga MX'),undefined);assert.equal(gameLeagueAlternative(null),undefined)
})
test('protected native profile input stays byte identical',()=>{
 assert.equal(createHash('sha256').update(fs.readFileSync('private/native-profile/1199.json')).digest('hex'),'3e554708ba217c8d7c06a695e3f0795f75baf2b2a6eda66ba78a266c98836015')
})

 test('custom bodies are approved per identity, never by propagating a shared code',()=>{
 for(const id of ['237386','232284','231478','231447','241096','241084','228702'])assert.equal(bodyType1199(nativeProfile(id),'en')?.label,'Unique');
 for(const id of ['243686','232278','228682'])assert.equal(bodyType1199(nativeProfile(id),'en'),null);
 })
