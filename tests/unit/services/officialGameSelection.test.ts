import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import * as official from '../../../lib/officialGameVisuals'
import data from '../../../lib/officialGameVisuals.json'
import * as nativeProfile from '../../../lib/nativeFc27Profile'
import * as economicFallback from '../../../lib/realEconomicGameFallback'
import * as readOnly from '../../../lib/prismaReadOnly'
import * as concurrency from '../../../lib/concurrentCatalogueReads'
import * as nationalityMembership from '../../../lib/nationalityMembership'
import {normalizePlayerSlugs,FAVORITES_LIMIT} from '../../../lib/playerSelections'
function fixture(existing?:string,birth='1991-04-23',game=true){
 const crest=Object.values(data.clubs)[0];const calls:unknown[]=[]
 const row={id:'player',externalId:'187363',slug:'julio-gonzalez-187363',name:'Julio González',dateOfBirth:new Date(birth),position:'GOL',imageUrl:existing??null,club:null,officialOverall:67,potential:75,attributes:null,secondaryPositions:[],playStyles:[],goalkeeperAttributes:null}
 const deps:Record<string,unknown>={
  './publicReadProjection.server':{projectPublicRead:async(_kind:string,_args:unknown,read:()=>Promise<unknown>)=>read()},
  'server-only':{},'../lib/nativeFc27Profile':nativeProfile,'../lib/realEconomicGameFallback':economicFallback,'../lib/prismaReadOnly':readOnly,'../lib/officialGameVisuals':official,'../lib/prisma':{prisma:{player:{findMany:async(args:unknown)=>{calls.push(args);return[row]}}}},
  '../mappers/mapDatabasePlayer':{calculateAge:()=>35,mapPlayStyles:()=>[]},'../lib/playerSelections':{normalizePlayerSlugs,FAVORITES_LIMIT},
  './fcIqRead.server':{readFcIq:()=>undefined},'./playStyleAvailabilityRead.server':{readPlayStyleAvailability:()=>undefined},
  './selectedGameStyles':{selectedGameStyles:()=>[]},
  '../lib/concurrentCatalogueReads':concurrency,
  '../lib/selectedEaCatalog.server':{selectedEaPlayer:()=>null,selectedRosterMembership:()=>undefined,selectedEaCatalog:()=>({edition:'FC27'})},
  '../lib/nationalityMembership':nationalityMembership,
  './nationalityEvidence.server':{profileNationalityPresentation:(identity:{id:string;eaId:string;dateOfBirth:string},context:string)=>{
   assert.deepEqual({...identity},{id:row.id,eaId:row.externalId,dateOfBirth:row.dateOfBirth.toISOString()});assert.equal(context,'GAME');return{codes:[],sources:{}}
  }},
  './selectedEaPlayerRead':{selectedAvailability:()=>undefined,selectedClubBindings:async()=>new Map()},
  './brandAssetReadService':{getBrandAssetsForEntities:async()=>({clubs:new Map([[crest.entityId,official.officialGameClubAsset({id:crest.entityId,eaId:crest.eaId})]]),leagues:new Map()})},
  '../lib/futscoutPotential/read':{futscoutPotentialReadSelect:{},readFutscoutPotential:()=>({potential:75})},
  '../lib/economicData/read':{economicMarketValueReadSelect:{},readEconomicMarketValue:()=>({marketValue:1000000})},
  './adminEconomic.server':{manualWage:()=>undefined,readManualEconomics:async()=>new Map()},
  './researchEconomicRead.server':{readResearchEconomics:async()=>new Map()},'../lib/researchEconomic':{researchWage:()=>undefined},
  '../lib/jointTransferContexts':{jointReadConfiguration:()=>game},'../lib/clubContextReadGate':{canReadClubContexts:()=>false},
  '../lib/genericGameWage.server':{readGenericGameWage:()=>undefined},'../lib/publicEconomicOverlay':{zeroGameSalary:()=>false,zeroGameFreeAgentEconomics:()=>false},
  '../lib/fc27Economics':{FC27_POLICY:{},fc27PublicationReady:()=>false},'../lib/fc27PublicProjection':{projectFC27PublicEconomics:()=>{throw Error('UNEXPECTED_ECONOMIC_CHANGE')}},
  './jointTransferRead.server':{readJointTransferSelections:async()=>new Map([['187363',{views:{game:{clubLabel:crest.name,playingClub:{id:crest.entityId,eaId:crest.eaId,name:crest.name}}}}]])},
 }
 const file='services/playerSelectionService.ts';const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
 const mod={exports:{}};vm.runInNewContext(code,{module:mod,exports:mod.exports,require:(name:string)=>{assert(Object.hasOwn(deps,name),'Unmocked dependency '+name);return deps[name]},process:{env:{}}},{filename:file})
 return {service:mod.exports as typeof import('../../../services/playerSelectionService'),calls,crest}
}
test('Game comparison delivers the published exact-identity portrait and crest without extra player queries',async()=>{
 const f=fixture();const rows=await f.service.getSelectedPlayers(['julio-gonzalez-187363'],2)
 assert.equal(rows.length,1);assert.equal(f.calls.length,1);assert(rows[0].image?.includes('/p187363.png'));assert.equal(rows[0].clubAsset?.storageUrl,f.crest.src)
 assert.equal(rows[0].marketValue,1000000);assert.equal(rows[0].potential,75)
 assert.equal(rows[0].confirmedAdditionalNationalities?.length,0)
})
test('Game comparison preserves an existing correct portrait and rejects a DOB mismatch',async()=>{
 const existing=await fixture('/existing-photo.png').service.getSelectedPlayers(['julio-gonzalez-187363'],2);assert.equal(existing[0].image,'/existing-photo.png')
 const mismatch=await fixture(undefined,'1991-04-24').service.getSelectedPlayers(['julio-gonzalez-187363'],2);assert.equal(mismatch[0].image,undefined)
})
