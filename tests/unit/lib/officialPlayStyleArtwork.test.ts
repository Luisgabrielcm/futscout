import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { playStyleArtwork, getPlayStyleVisual } from '../../../lib/playStyleAssets'
const privateManifest = 'audit/internal-asset-provenance/playstyles.json'
const manifest: {
  authorizationBasis: string
  scope: string[]
  termOrExpiry: string
  files: { key: string; variant: string; index: number; sha256: string }[]
} | null = fs.existsSync(privateManifest) ? JSON.parse(fs.readFileSync(privateManifest, 'utf8')) : null
const attribution = JSON.parse(fs.readFileSync('public/playstyles/ea-fc27/ATTRIBUTION.json', 'utf8')) as {
 attribution: string
 files: { key: string; variant: string; path: string }[]
}
test('all 36 validated styles retain normal and gold PNGs and their public credits',()=>{
 assert.equal(Object.keys(playStyleArtwork).length,36);assert.equal(attribution.attribution,'EA SPORTS FC');assert.equal(attribution.files.length,72)
 for(const [key,art] of Object.entries(playStyleArtwork)){
  assert.notEqual(art.normal,art.plus)
  for(const [level,src] of [['normal',art.normal],['plus',art.plus]] as const){
   assert(src);const bytes=fs.readFileSync('public'+src)
   assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
   const entry=attribution.files.find(f=>f.key===key&&f.variant===level);assert(entry)
   assert.equal(entry.path,'public'+src)
   if (manifest) {
    const original=manifest.files.find(file=>file.key===key&&file.variant===level);assert(original)
    assert.equal(createHash('sha256').update(bytes).digest('hex'),original.sha256)
   }
   for(const locale of ['pt','en'] as const){const v=getPlayStyleVisual({id:key,name:key,level},locale);assert.equal(v.iconSrc,src);assert.equal(v.isPlus,level==='plus')}
  }
  assert(fs.existsSync('public/playstyles/futscout/'+key+'.svg'),'Preserved own artwork')
 }
})
test('officially resolved Enforcer and Cross Claimer retain their confirmed texture identities', {skip: manifest ? false : 'Requires internal artwork manifest'},()=>{
 assert(manifest)
 for(const [key,index] of [['enforcer',29],['cross-claimer',32]] as const){const items: { index: number }[]=manifest.files.filter(file=>file.key===key);assert.equal(items.length,2);assert(items.every(file=>file.index===index))}
})
test('owner-reported authorization includes only the explicitly confirmed visual categories', {skip: manifest ? false : 'Requires internal artwork manifest'},()=>{
 assert(manifest)
 assert.equal(manifest.authorizationBasis,'APPROVED_OWNER_REPORTED_SUPPLIER_AUTHORIZATION')
 assert(manifest.scope.includes('EA_ORIGINAL_PLAYSTYLES_PLUS'));assert.equal(manifest.termOrExpiry,'NOT_PROVIDED')
})
