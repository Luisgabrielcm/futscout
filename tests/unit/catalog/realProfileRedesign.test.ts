import assert from 'node:assert/strict'
import test from 'node:test'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
import Statistics,{competitionGroups} from '../../../app/components/PlayerSeasonStatistics'
import type {RealStatisticView} from '../../../lib/realStatistics'
const {default:Header}=loadCatalogModule<typeof import('../../../app/components/PlayerRealLifeHeader')>('app/components/PlayerRealLifeHeader.tsx',{})
const {default:History}=loadCatalogModule<typeof import('../../../app/components/PlayerRealHistory')>('app/components/PlayerRealHistory.tsx',{})
const row:RealStatisticView={id:'one',season:2026,apiTeamId:1,apiLeagueId:2,teamName:'Club',competitionName:'League',position:'Midfielder',appearances:10,minutes:900,goals:0,assists:null,tackles:25,yellowCards:0,redCards:null,coverage:'partial',observedAt:'2026-10-20',source:'API-Football'}
for(const locale of ['pt','en'] as const){test(locale+': header contains portrait, citizenship and four economics',()=>{
 const html=renderToStaticMarkup(createElement(Header,{locale,player:{id:'p',slug:'p',name:'Player',imageUrl:null,nationality:'France',eaCatalogClub:{slug:'game',name:'Game club'},approvedCurrentClub:null}}));assert.match(html,/Player/);assert.equal((html.match(/<dt\b[^>]*>/g)??[]).length,4);assert.match(html,/countryFlag/);assert.match(html,/selecoes\/fr\?economicContext=REAL/);assert.doesNotMatch(html,/Game club|clubLogo|OVR|Potential|Potencial/)
});test(locale+': competition rows keep exact counts, zero and missing, without provider text',()=>{
 const html=renderToStaticMarkup(createElement(Statistics,{locale,rows:[row]}));assert.match(html,/<td class="realTackles">25<\/td>/);assert.match(html,/<td>0<\/td>/);assert.match(html,/<td>—<\/td>/);assert.match(html,/<details/);assert.doesNotMatch(html,/careerMetricGrid|API-Football|2026-10-20|Collected|Coletado/)
});test(locale+': absent career data remains unknown; verified history is chronological',()=>{
 const empty=renderToStaticMarkup(createElement(History,{locale,section:'summary'}));assert.equal((empty.match(/<td>—<\/td>/g)??[]).length,5);assert.doesNotMatch(empty,/<td>0/)
 const html=renderToStaticMarkup(createElement(History,{locale,section:'transfers',data:{source:'validated-fixture',transfers:[{date:'2020-01-01',from:'Old',to:'Middle',typeRaw:'Loan'},{date:'2025-01-01',from:'Middle',to:'New',typeRaw:'Free'}]}}));assert(html.indexOf('Free')<html.indexOf('Loan'));assert.doesNotMatch(html,/market|mercado/)
})}
test('overlapping competition records are not added; exact duplicates are collapsed',()=>{assert.equal(competitionGroups([row,{...row,id:'dup'}])[0].aggregate?.appearances,10);const conflict=competitionGroups([row,{...row,id:'other',apiTeamId:3,teamName:'Other',appearances:12}])[0];assert.equal(conflict.aggregate,null);assert.equal(conflict.rows.length,2);assert.equal(competitionGroups([{...row,apiLeagueId:null},{...row,id:'unknown',apiLeagueId:null}]).length,2)})
