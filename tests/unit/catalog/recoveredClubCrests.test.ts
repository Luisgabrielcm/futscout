import assert from 'node:assert/strict'
import {test} from 'node:test'
import fs from 'node:fs'

import rows from '../../../lib/recoveredClubCrests.json'
import {recoveredClubCrest} from '../../../lib/recoveredClubCrests'
const env={VERCEL_ENV:'preview',FUTSCOUT_RECOVERED_BRANDS_PREVIEW:'1',BRAND_ASSET_PUBLICATION_ENABLED:'true'}
test('eight held crests retain metadata and are excluded from the public package',()=>{
 assert.equal(new Set(rows.map(r=>r.clubId)).size,8)
 for(const r of rows){assert.equal(recoveredClubCrest(r.clubId,false,env)?.eaId,r.eaId);assert.match(r.sha256,/^[a-f0-9]{64}$/);assert.equal(fs.existsSync('public'+r.src),false,'PREVIEW_ONLY_ASSET_MUST_NOT_BE_PUBLIC');assert(r.attribution&&r.license&&r.licenseUrl&&r.sourceUrl);assert.match(r.scope,/EDITORIAL_CLUB_IDENTIFIER_PRIVATE_PREVIEW_ONLY/)}
})
test('existing references, denylist, unrelated identity and Production never get a replacement',()=>{
 for(const r of rows){assert.equal(recoveredClubCrest(r.clubId,true,env),undefined);assert.equal(recoveredClubCrest(r.clubId,false,{...env,VERCEL_ENV:'production'}),undefined);assert.equal(recoveredClubCrest(r.clubId,false,{...env,BRAND_ASSET_PUBLICATION_ENABLED:'false'}),undefined);assert.equal(recoveredClubCrest(r.clubId,false,{...env,BRAND_ASSET_BLOCKED_ENTITY_IDS:r.clubId}),undefined)}
 assert.equal(recoveredClubCrest('same-name-different-club',false,env),undefined)
})
