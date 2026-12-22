import assert from 'node:assert/strict'
import {test} from 'node:test'
import fs from 'node:fs'
import crypto from 'node:crypto'
import {recoveredGamePortrait,recoveredRealPortrait} from '../../../lib/gamePortraitRecovery'
import rows from '../../../lib/gamePortraitRecovery.json'
import congo from '../../../lib/nativeCongoFlag.json'
import {nativeCongoFlag} from '../../../lib/nativeNationalityFlag'
import {getCountryFlag} from '../../../lib/countryFlags'
import {nativeProfile} from '../../../lib/nativeFc27Profile.server'
import {editorialLeaguePreview} from '../../../lib/officialEditorialLeaguePreview'

test('reviewed portraits load immutable local bytes and retain commercial licence attribution',()=>{
 assert.equal(new Set(rows.map(x=>x.eaId)).size,rows.length)
 for(const r of rows){assert.match(r.sourceUrl,/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);assert.match(r.licenseUrl,/^https:\/\/creativecommons\.org\//);assert(r.author.trim());assert(['CC0','CC BY 2.0','CC BY 3.0','CC BY 4.0','CC BY-SA 2.0','CC BY-SA 3.0','CC BY-SA 4.0','Public domain'].includes(r.license),r.license);assert.equal(crypto.createHash('sha256').update(fs.readFileSync('public'+r.src)).digest('hex'),r.sha256)}
})
test('recovery fills allowed Game holes with exact EA ID and unchanged canonical birth date',()=>{
 for(const r of rows){const p={image:undefined,dateOfBirth:r.birthDate,nativeGameProfile:nativeProfile(r.eaId)};if ('scope' in r && r.scope === 'REAL') assert.notEqual(recoveredGamePortrait(p)?.src,r.src); else assert.equal(recoveredGamePortrait(p)?.src,r.src);assert.equal(recoveredGamePortrait({...p,image:'https://existing.invalid/correct.jpg'}),null);assert.equal(recoveredGamePortrait({...p,dateOfBirth:'1900-01-01'}),null);assert.equal(recoveredGamePortrait({...p,transferContext:'REAL'}),null)}
})
test('new unambiguous flags load locally while generic Congo and Chinese Taipei stay unknown',()=>{
 for(const label of ['Northern Ireland','Eritrea','Kazakhstan','Mauritius','Oman','Qatar','Sudan','Vietnam','Yemen','Republic of Congo','Korea DPR','North Korea','Coreia do Norte']){const flag=getCountryFlag(label);assert(flag?.iconSrc,label);assert.match(fs.readFileSync('public'+flag.iconSrc,'utf8'),/<svg\b/)}
 assert.equal(getCountryFlag('Korea DPR')?.code,'KP');assert.equal(getCountryFlag('Korea Republic')?.code,'KR');assert.equal(getCountryFlag('Korea'),null)
 assert.equal(getCountryFlag('Congo'),null);assert.equal(getCountryFlag('Chinese Taipei'),null)
})

test('Real reuses only exact licensed identities and preserves all existing Real portraits',()=>{
 for(const r of rows){const p={eaId:r.eaId,dateOfBirth:r.birthDate,imageUrl:null};assert.equal(recoveredRealPortrait(p)?.src,r.src);assert.equal(recoveredRealPortrait({...p,imageUrl:'/existing-real.jpg'}),null);assert.equal(recoveredRealPortrait({...p,dateOfBirth:'1900-01-01'}),null);assert.equal(recoveredRealPortrait({...p,eaId:null}),null)}
})
test('CG override requires exact native identity and birth date, never another Congo source',()=>{
 assert.equal(congo.length,20)
 for(const r of congo){assert.equal(nativeCongoFlag(r.eaId,r.birthDate),'CG');assert.equal(nativeCongoFlag(r.eaId,'1900-01-01'),undefined)}
 assert.equal(nativeCongoFlag('231747','1998-12-20'),undefined)
})
test('official AUF review does not replace existing art or enable public Production trademark delivery',()=>{
 const id='bccb7d42-853a-429e-befc-c6eaa668167f'
 const env={VERCEL_ENV:'preview',FUTSCOUT_AUF_EDITORIAL_PREVIEW:'1',BRAND_ASSET_PUBLICATION_ENABLED:'true'}
 assert.equal(editorialLeaguePreview(id,false,env),'/brand-assets/auf/liga-auf-white.png')
 assert.equal(editorialLeaguePreview(id,true,env),undefined)
 assert.equal(editorialLeaguePreview(id,false,{...env,VERCEL_ENV:'production'}),undefined)
 assert.equal(editorialLeaguePreview('unrelated',false,env),undefined)
 assert.equal(editorialLeaguePreview(id,false,{...env,BRAND_ASSET_PUBLICATION_ENABLED:'false'}),undefined)
})
