import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readPublicPlayerBySlug} from '../../../services/publicPlayerRead'
import type {PrismaClient,Prisma} from '../../../app/generated/prisma/client'
test('public profile lookup enforces visibility and the exact slug in one database call',async()=>{
 const calls:Prisma.PlayerFindFirstArgs[]=[];const include={attributes:true};const result={id:'public-player'}
 const db={player:{findFirst:async(args:Prisma.PlayerFindFirstArgs)=>{calls.push(args);return result},findUnique:()=>{throw Error('REDUNDANT_ROUND_TRIP')}}} as unknown as Pick<PrismaClient,'player'>
 assert.equal(await readPublicPlayerBySlug(db,'same-name-123',include),result)
 assert.equal(calls.length,1);assert.deepEqual(calls[0].where,{slug:'same-name-123',eaImportVisibility:'PUBLIC'});assert.equal(calls[0].include,include)
})
test('missing or nonpublic profiles stay unavailable without a second database query',async()=>{
 let calls=0;const db={player:{findFirst:async()=>{calls++;return null}}} as unknown as Pick<PrismaClient,'player'>
 assert.equal(await readPublicPlayerBySlug(db,'private-profile',{}),null);assert.equal(calls,1)
})
