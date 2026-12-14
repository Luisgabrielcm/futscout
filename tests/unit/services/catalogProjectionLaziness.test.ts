import test from 'node:test'
import assert from 'node:assert/strict'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import * as economics from '../../../lib/fc27CatalogEconomics'
import * as overlay from '../../../lib/publicEconomicOverlay'
import { projectFC27PublicEconomics } from '../../../lib/fc27PublicProjection'

test('24,612 numeric candidates retain precedence while only selected cells are formatted once', () => {
  let presentations=0
  const projector=loadCatalogModule<typeof import('../../../lib/fc27PublicProjection')>('lib/fc27PublicProjection.ts',{
    './fc27CatalogEconomics':{catalogEconomics:(...args:Parameters<typeof economics.catalogEconomics>)=>{
      const result=economics.catalogEconomics(...args)
      return new Proxy(result,{get(target,key,receiver){if(key==='cells')presentations++;return Reflect.get(target,key,receiver)}})
    }}, './publicEconomicOverlay':overlay,
  })
  const manual={salary:{weeklyEur:'1250',taxType:'GROSS' as const,composition:'BASE' as const},
    contract:{start:null,until:'2030-12-31',renewed:null},
    clause:{status:'NO' as const,amount:null,currency:null,conditions:null,validUntil:null},revisions:{}}
  const values=Array.from({length:24612},(_,i)=>{
    const value=projector.projectFC27PublicEconomics('REAL',undefined,manual,undefined,undefined,String(i),'en',false)
    assert.equal(value.contractYear,2030);assert.equal(value.clauseEur,null)
    return value
  })
  assert.equal(presentations,0,'whole-catalog filtering must not build display cells')
  const expected=projectFC27PublicEconomics('REAL',undefined,manual,undefined,undefined,'0','en')
  for(const value of values.slice(0,24)){
    assert.deepEqual(JSON.parse(JSON.stringify(value.cells)),JSON.parse(JSON.stringify(expected.cells)))
    assert.equal(value.cells,value.cells,'same invocation returns its own already formatted cells')
  }
  assert.equal(presentations,24)
})
