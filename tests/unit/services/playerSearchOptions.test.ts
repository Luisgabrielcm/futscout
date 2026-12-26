import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'

test('lazy options preserve the complete source, context, accent search, league scope and all pages', async () => {
  let reads = 0
  const source = {clubs:Array.from({length:2121},(_,i)=>({id:String(i),name:i===2100?'São Paulo':`Club ${i}`,league:i%2?'one':'two'})),
    leagues:Array.from({length:394},(_,i)=>({id:String(i),slug:`league-${i}`,name:`League ${i}`}))}
  const service = loadCatalogModule<typeof import('../../../services/playerSearchOptions.server')>('services/playerSearchOptions.server.ts', {
    'server-only':{},'./playerService':{getPlayerSearchOptions:async(context:string)=>{assert.equal(context,'REAL');reads++;return source}},
  })
  const empty = await service.getSearchOptionSeed('REAL',{})
  assert.equal(empty.club,null);assert.equal(empty.league,null);assert.equal(reads,0)
  const seed = await service.getSearchOptionSeed('REAL',{currentClub:'2100',league:'league-393'})
  assert.equal(seed.club?.label,'São Paulo');assert.equal(seed.club?.league,'two');assert.equal(seed.league?.value,'league-393')
  const all = new Set<string>()
  for(let page=1;page<=54;page++) {
    const result=await service.getSearchOptionPage('REAL','clubs','','',page)
    assert.equal(result.total,2121);assert(result.items.length<=40)
    result.items.forEach(row=>{assert(!all.has(row.value));all.add(row.value)})
  }
  assert.equal(all.size,2121)
  const filtered=await service.getSearchOptionPage('REAL','clubs','sao','two',1)
  assert.deepEqual(JSON.parse(JSON.stringify(filtered.items)),[{value:'2100',label:'São Paulo',league:'two'}])
  assert.equal((await service.getSearchOptionPage('REAL','clubs','sao','one',1)).total,0)
  assert.equal((await service.getSearchOptionPage('REAL','leagues','','',10)).items.at(-1)?.value,'league-393')
})
