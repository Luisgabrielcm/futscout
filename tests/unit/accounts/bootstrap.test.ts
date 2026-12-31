import {test} from 'node:test'
import assert from 'node:assert/strict'
import {bootstrapAuthorization} from '../../../lib/accounts/bootstrap.server'
test('administrator bootstrap requires independent explicit server authorization',()=>{
 const env={ACCOUNT_ADMIN_BOOTSTRAP_ENABLED:'1',ACCOUNT_ADMIN_BOOTSTRAP_SECRET:'isolated-unit-fixture-only-not-a-secret-2026',ACCOUNT_ADMIN_BOOTSTRAP_EMAIL:'Owner@Example.invalid'}
 assert.throws(()=>bootstrapAuthorization(null,env));assert.throws(()=>bootstrapAuthorization('wrong',env));assert.throws(()=>bootstrapAuthorization(env.ACCOUNT_ADMIN_BOOTSTRAP_SECRET,{...env,ACCOUNT_ADMIN_BOOTSTRAP_ENABLED:'0'}));assert.equal(bootstrapAuthorization(env.ACCOUNT_ADMIN_BOOTSTRAP_SECRET,env),'owner@example.invalid')
})
