import assert from 'node:assert/strict'
import test from 'node:test'
import {renderToStaticMarkup} from 'react-dom/server'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
import * as fc27 from '../../../lib/fc27Economics'
import {withoutWeeklyUnit} from '../../../lib/playerCareerPresentation'
const blank={salary:null,contract:null,clause:null}
const text=(s:string)=>s.replace(/<small[\s\S]*?<\/small>/g,'').replace(/<!--[\s\S]*?-->/g,'').replace(/<[^>]*>/g,'').trim()
const fields=(h:string)=>[...h.matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g)].map(m=>text(m[2]))
for(const locale of ['pt','en']as const){for(const kind of ['principal','frozen','original-currency','retired','missing']as const)test(`${locale}: compact header preserves ${kind} values and public privacy`,async()=>{
 const wage={salary:{value:{weeklyAmount:'319231',weeklyEur:'319231',currency:'EUR',taxType:'GROSS',composition:'BASE',season:'2026',fx:null},classification:'ESTIMATED',sourceUrl:'https://source.invalid',sourcePublishedOn:null},contract:{until:'2029',precision:'YEAR'},clause:{status:'YES',amount:'1000000000',currency:'EUR',conditions:'PRIVATE_CONDITION',validUntil:null}}
 if(kind==='original-currency')Object.assign(wage.salary,{value:{weeklyAmount:'95000',currency:'GBP',taxType:'GROSS',composition:'BASE'}})
 const game=kind==='principal'?{salary:{amount:320577,currency:'EUR',period:'WEEK'},contractYear:2027,clause:{status:'UNKNOWN',amount:null,currency:null},source:'EA SPORTS FC 27'}:undefined
 const reference=kind==='frozen'?{salary:{value:locale==='pt'?'£ 95.000/semana':'£ 95,000/week',source:'PRIVATE_FROZEN_ORIGIN'},contract:{value:'2030',source:'PRIVATE_SOURCE'},clause:null}:blank
 const Component=loadCatalogModule<typeof import('../../../app/components/PlayerPublishedEconomics')>('app/components/PlayerPublishedEconomics.tsx',{'../../lib/realEconomicReadGate':{canReadRealEconomics:()=>kind==='principal'||kind==='original-currency'},'../../services/fc27EconomicRead.server':{readFC27Economics:async()=>game},'../../services/realEconomicGapReferences.server':{readRealEconomicGapReference:()=>reference,readReviewedRealClub:()=>null},'../../services/adminEconomic.server':{readManualEconomics:async()=>new Map(),manualWage:()=>undefined},'../../services/researchEconomicRead.server':{readResearchEconomics:async()=>new Map(kind==='principal'||kind==='original-currency'||kind==='retired'?[['p',wage]]:[])},'../../lib/fc27Economics':{...fc27,FC27_POLICY:fc27.fc27ReleaseGate(true)}}).default
 const props={playerId:'p',eaId:'12',locale,retiredConfirmed:kind==='retired'},sectionNode=await Component(props),section=sectionNode?renderToStaticMarkup(sectionNode):''
 const header=renderToStaticMarkup(await Component({...props,presentation:'header',realMarketValue:{marketValueReadState:'READY',marketValue:90000000,marketCurrency:'EUR',economicMarketValue:{provider:'LIVE_FOOTBALL',observedAt:'2026-12-01'}}}))
 const before=fields(section),after=fields(header)
 assert.equal(after.length,4)
 for(let i=0;i<3;i++)assert.equal(after[i+1],i===0?withoutWeeklyUnit(before[i])??'—':before[i]??'—')
 assert.doesNotMatch(header,/PRIVATE_|source.invalid|sourceUrl|FC27_EXTRACTED|\/semana|\/week|<a /)
 if(kind==='principal'){assert.deepEqual(after,['€ 90M',locale==='pt'?'€ 319,2K':'€ 319.2K','2029','€ 1B']);assert.doesNotMatch(header,/320[.,]577|320[.,]6K/)}
 if(kind==='frozen'||kind==='original-currency')assert.equal(after[1],'£ 95K')
 if(kind==='retired')assert.equal(after[1],locale==='pt'?'€ 0':'€ 0')
 if(kind==='missing')assert.deepEqual(after.slice(1),['—','—','—'])
})}
