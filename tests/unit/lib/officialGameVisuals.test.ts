import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { applyOfficialGameVisuals, officialGameFlag, officialGameNationalCrest, officialGamePortrait } from '../../../lib/officialGameVisuals'
import data from '../../../lib/officialGameVisuals.json'
import type { Player } from '../../../types/player'
test('original Game crests, missing flags and national emblems match delivered PNG hashes',()=>{
 assert.equal(Object.keys(data.clubs).length,117);assert.equal(data.flags.length,5);assert.equal(Object.keys(data.nationalTeams).length,31)
 for(const r of [...Object.values(data.clubs),...data.flags,...Object.values(data.nationalTeams)]){const bytes=fs.readFileSync('public'+r.src);assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(createHash('sha256').update(bytes).digest('hex'),r.sha256)}
})
function fixture(row=Object.values(data.clubs)[0]){return {id:'fixture',image:undefined,club:{id:row.entityId,eaId:row.eaId,name:row.name,imageUrl:null,asset:null},marketValue:123456,potential:88,dateOfBirth:'2000-01-01'} as unknown as Player}
test('Game-only crest overlay fills a missing identity-bound asset and preserves Real',()=>{
 const p=fixture();applyOfficialGameVisuals(p,'GAME');assert(p.club?.asset?.storageUrl?.startsWith('/ea-fc27/clubs/'));assert.equal(p.marketValue,123456);assert.equal(p.potential,88)
 const real=fixture(),before=structuredClone(real);applyOfficialGameVisuals(real,'REAL');assert.deepEqual(real,before)
})
test('correct existing references and different entity identities are never replaced',()=>{
 const p=fixture();p.club!.imageUrl='/correct-existing.png';applyOfficialGameVisuals(p,'GAME');assert.equal(p.club!.imageUrl,'/correct-existing.png');assert.equal(p.club!.asset,null)
 const other=fixture();other.club!.id='another-entity';applyOfficialGameVisuals(other,'GAME');assert.equal(other.club!.asset,null)
 const photo=fixture();photo.image='/correct-existing-photo.jpg';applyOfficialGameVisuals(photo,'GAME');assert.equal(photo.image,'/correct-existing-photo.jpg')
})
test('central entity blocks remain effective for an otherwise authorized EA fallback',()=>{
 const p=fixture(),old=process.env.BRAND_ASSET_BLOCKED_ENTITY_IDS;process.env.BRAND_ASSET_BLOCKED_ENTITY_IDS=p.club!.id
 try{applyOfficialGameVisuals(p,'GAME');assert.equal(p.club!.asset,null)}finally{if(old===undefined)delete process.env.BRAND_ASSET_BLOCKED_ENTITY_IDS;else process.env.BRAND_ASSET_BLOCKED_ENTITY_IDS=old}
})
test('three native flag identities use explicit aliases and never a fuzzy country match',()=>{
 for(const name of ['South Sudan','Sudão do Sul','St. Vincent and the Grenadines','Turks and Caicos Islands'])assert(officialGameFlag(name)?.startsWith('/ea-fc27/flags/'))
 assert.equal(officialGameFlag('Sudan'),'/ea-fc27/flags/141.png');assert.equal(officialGameFlag('Vietnam'),'/ea-fc27/flags/192.png');assert.equal(officialGameFlag('Congo'),undefined);assert.equal(officialGameFlag('Unknown'),undefined)
})
test('national crests resolve only by native team ID; flags in crest slots are not relabeled',()=>{
 assert(officialGameNationalCrest('1318'));assert.equal(officialGameNationalCrest('974'),null);assert.equal(officialGameNationalCrest('nonexistent'),null)
})
test('portrait evidence requires the exact EA ID and canonical birth date',()=>{
 assert.equal(officialGamePortrait('unknown','2000-01-01'),null)
 for(const row of Object.values(data.portraits) as {eaId:string;birthDate:string;src:string}[]){assert.equal(officialGamePortrait(row.eaId,row.birthDate)?.src,row.src);assert.equal(officialGamePortrait(row.eaId,'1900-01-01'),null)}
})

test('canonical EA provider publication blocks are respected without an alias workaround',()=>{const p=fixture(),old=process.env.BRAND_ASSET_BLOCKED_PROVIDERS;process.env.BRAND_ASSET_BLOCKED_PROVIDERS='ea-ratings';try{applyOfficialGameVisuals(p,'GAME');assert.equal(p.club!.asset,null)}finally{if(old===undefined)delete process.env.BRAND_ASSET_BLOCKED_PROVIDERS;else process.env.BRAND_ASSET_BLOCKED_PROVIDERS=old}})

test('665 incremental EA portraits fill only missing Game photos with the exact birth date',()=>{
 assert.equal(Object.keys(data.portraits).length,665)
 for(const row of Object.values(data.portraits)){
  if(row.src.startsWith('/')){assert.equal(row.eaId,'264002');assert.equal(row.src,'/ea-fc27/portraits/264002.png');assert.equal(createHash('sha256').update(fs.readFileSync('public'+row.src)).digest('hex'),row.sha256)}else assert.equal(new URL(row.src).hostname,'ratings-images-prod.pulse.ea.com')
  assert(row.src.includes('/p'+row.eaId+'.png')||row.src==='/ea-fc27/portraits/264002.png')
  assert.equal(row.sha256.length,64)
  const make=()=>({...fixture(),nativeGameProfile:{eaId:row.eaId},dateOfBirth:row.birthDate,image:undefined}) as unknown as Player
  const game=make();applyOfficialGameVisuals(game,'GAME');assert.equal(game.image,row.src)
  const real=make();applyOfficialGameVisuals(real,'REAL');assert.equal(real.image,undefined)
  const mismatch=make();mismatch.dateOfBirth='1900-01-01';applyOfficialGameVisuals(mismatch,'GAME');assert.equal(mismatch.image,undefined)
  const existing=make();existing.image='/existing-correct.jpg';applyOfficialGameVisuals(existing,'GAME');assert.equal(existing.image,'/existing-correct.jpg')
 }
})

test('projected Game clubs lacking an EA field use only the validated internal entity crosswalk',()=>{
 const projected=fixture();delete projected.club!.eaId;applyOfficialGameVisuals(projected,'GAME');assert(projected.club!.asset?.storageUrl)
 const unknown=fixture();delete unknown.club!.eaId;unknown.club!.id='unknown';applyOfficialGameVisuals(unknown,'GAME');assert.equal(unknown.club!.asset,null)
 const conflicting=fixture();conflicting.club!.eaId='conflicting';applyOfficialGameVisuals(conflicting,'GAME');assert.equal(conflicting.club!.asset,null)
 const real=fixture();delete real.club!.eaId;const before=structuredClone(real);applyOfficialGameVisuals(real,'REAL');assert.deepEqual(real,before)
})
