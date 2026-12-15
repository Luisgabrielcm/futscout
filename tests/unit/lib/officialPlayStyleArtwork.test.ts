import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { playStyleArtwork, getPlayStyleVisual } from '../../../lib/playStyleAssets'
import manifest from '../../../public/playstyles/ea-fc27/ATTRIBUTION.json'
test('all 36 validated styles have distinct original normal and gold PNGs with source hashes',()=>{
 assert.equal(Object.keys(playStyleArtwork).length,36);assert.equal(manifest.files.length,72)
 for(const [key,art] of Object.entries(playStyleArtwork)){
  assert.notEqual(art.normal,art.plus)
  for(const [level,src] of [['normal',art.normal],['plus',art.plus]] as const){
   assert(src);const bytes=fs.readFileSync('public'+src)
   assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
   const entry=manifest.files.find(f=>f.key===key&&f.variant===level);assert(entry)
   assert.equal(createHash('sha256').update(bytes).digest('hex'),entry.sha256)
   for(const locale of ['pt','en'] as const){const v=getPlayStyleVisual({id:key,name:key,level},locale);assert.equal(v.iconSrc,src);assert.equal(v.isPlus,level==='plus')}
  }
  assert(fs.existsSync('public/playstyles/futscout/'+key+'.svg'),'Preserved own artwork')
 }
})
test('officially resolved Enforcer and Cross Claimer retain their confirmed texture identities',()=>{
 for(const [key,index] of [['enforcer',29],['cross-claimer',32]] as const){const items=manifest.files.filter(f=>f.key===key);assert.equal(items.length,2);assert(items.every(f=>f.index===index))}
})
test('owner-reported authorization includes only the explicitly confirmed visual categories',()=>{
 assert.equal(manifest.authorizationBasis,'APPROVED_OWNER_REPORTED_SUPPLIER_AUTHORIZATION')
 assert(manifest.scope.includes('EA_ORIGINAL_PLAYSTYLES_PLUS'));assert.equal(manifest.termOrExpiry,'NOT_PROVIDED')
})
