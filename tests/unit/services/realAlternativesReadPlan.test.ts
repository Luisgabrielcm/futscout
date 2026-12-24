import assert from 'node:assert/strict'
import {test} from 'node:test'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
test('Real profile alternatives load the shared reference without requesting season statistics',async()=>{
 let reads=0
 const {default:Alternatives}=loadCatalogModule<typeof import('../../../app/components/RealPlayerAlternatives')>('app/components/RealPlayerAlternatives.tsx',{
  '../../services/playerSelectionService':{getContextualSelectedPlayers:async(slugs:string[],limit:number,locale:string,context:string,statistics?:boolean)=>{
   reads++;assert.deepEqual(Array.from(slugs),['fixture']);assert.equal(limit,2);assert.equal(locale,'en');assert.equal(context,'REAL');assert.equal(statistics,undefined)
   return[{id:'id',slug:'fixture',name:'Fixture',age:23,potential:85,marketValue:1000000}]
  }},
 })
 const element=await Alternatives({slug:'fixture',locale:'en',catalog:'membershipContext=REAL'})
 assert.equal(reads,1);assert.equal(element?.props.reference.id,'id');assert.equal(element?.props.context,'REAL')
})
