import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {verifyPublicReadConfiguration} from '../../../lib/publicReadConfiguration'

test('configuration proof compares only whitelisted reader policies and never returns their values or hashes',()=>{
  const env={FUTSCOUT_FCIQ_ENABLED:'1',FUTSCOUT_PLAYSTYLE_STATE_ENABLED:'0'},names=Object.keys(env)
  const hash=createHash('sha256').update(JSON.stringify(names.sort().map(name=>[name,env[name as keyof typeof env]]))).digest('hex')
  assert.deepEqual(verifyPublicReadConfiguration(env,names,hash),{present:true,consistent:true})
  assert.deepEqual(verifyPublicReadConfiguration(env,names,'a'.repeat(64)),{present:true,consistent:false})
  assert.deepEqual(verifyPublicReadConfiguration({},names,hash),{present:false,consistent:false})
  for(const name of ['DATABASE_URL','DIRECT_URL','CATALOGUE_ADMISSION_ED25519','FUTSCOUT_ADMIN_PASSWORD_HASH','FUTSCOUT_NEW_UNREVIEWED_SECRET'])
    assert.throws(()=>verifyPublicReadConfiguration({[name]:'private'},[name],hash),/SCOPE/)
  assert.throws(()=>verifyPublicReadConfiguration(env,[names[0],names[0]],hash),/SCOPE/)
})
