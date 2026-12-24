import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {realMetricValue,realMetricWinner,realStatisticScopes,realStatisticChoices} from '../../../lib/realStatisticComparison'
import {cachedRealStatistics,mergeRealStatisticObservations} from '../../../lib/realStatisticCache'
import {projectRealStatistics,type RealStatisticView} from '../../../lib/realStatistics'
import {publicSeasonStatistics,type PublicSeasonStatistic} from '../../../lib/publicSeasonStatistics'
import {workspaceRoute} from '../../../lib/scoutWorkspace'
import {compareHref} from '../../../lib/comparisonNavigation'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
const row=(overrides:Partial<PublicSeasonStatistic>={}):PublicSeasonStatistic=>({id:'a',season:2026,apiTeamId:1,apiLeagueId:39,teamName:'Club A',competitionName:'League',appearances:2,minutes:180,goals:0,assists:null,...overrides})
const raw={player:{id:100,birth:{date:'2000-01-01'}},statistics:[{team:{id:1,name:'Club A'},league:{id:39,name:'League',season:2026},games:{appearences:2,minutes:180,lineups:2,rating:'7.25',position:'Goalkeeper'},goals:{total:0,assists:null,saves:7,conceded:1},passes:{total:50,accuracy:95},cards:{yellow:0,red:0},penalty:{saved:0}}]}
const digest='a'.repeat(64),date='2026-12-23T10:00:00Z'
const cached=()=>cachedRealStatistics(raw,{apiId:100,birthDate:'2000-01-01'},date,digest)
test('per90 preserves source zeros, missing values, denominators and unscaled ratings/sample size',()=>{
 assert.equal(realMetricValue(row(),'goals','per90'),0);assert.equal(realMetricValue(row({goals:2}),'goals','per90'),1);assert.equal(realMetricValue(row({goals:null}),'goals','total'),null)
 for(const minutes of [0,null,-1])assert.equal(realMetricValue(row({minutes}),'goals','per90'),null)
 assert.equal(realMetricValue(row({rating:7.25}),'rating','per90'),7.25);assert.equal(realMetricValue(row(),'appearances','per90'),2)
 assert.equal(realMetricValue(row({rating:0,appearances:0}),'rating','total'),null);assert.equal(realMetricValue(row({rating:7.25,appearances:null}),'rating','total'),7.25)
})
test('best-result direction handles fewer cards/conceded, ties, missing opponents and positive metrics',()=>{
 assert.equal(realMetricWinner([0,2],'lower'),0);assert.equal(realMetricWinner([3,7],'higher'),1);assert.equal(realMetricWinner([0,null],'higher'),null);assert.equal(realMetricWinner([0,0],'lower'),null);assert.equal(realMetricWinner([30,20],null),null)
})
test('duplicate snapshots and transfer stints never double-count; only one verified collection permits totals',()=>{
 const a=row({aggregationKey:'verified:one',rating:7,goals:2}),b=row({id:'b',apiTeamId:2,teamName:'Club B',aggregationKey:'verified:one',rating:8,minutes:90,goals:1})
 const choices=realStatisticChoices([a,a,b]);assert.equal(choices.length,3);const total=choices.find(r=>r.scopeKind==='COMPETITION_TOTAL')!;assert(total);assert.equal(total.goals,3);assert.equal(total.minutes,270);assert.equal(total.rating,null);assert.equal(total.assists,null);assert.equal(realMetricValue(total,'goals','per90'),1)
 assert.equal(realStatisticChoices([a,{...b,aggregationKey:'another-collection'}]).length,2)
 assert.equal(realStatisticChoices([a,{...b,season:2024}]).length,2);assert.equal(realStatisticChoices([a,{...b,apiLeagueId:null}]).length,2)
 assert.equal(realStatisticScopes([row(),row({id:'duplicate'})]).length,1)
})
test('conflicting unidentified snapshots are withheld, and dated newer snapshots replace older ones',()=>{
 const conflict=realStatisticScopes([row(),row({id:'b',goals:4})])[0];assert.equal(conflict.goals,null);assert.equal(conflict.aggregationKey,undefined)
 const latest=realStatisticScopes([row({observedAt:'2026-10-01'}),row({id:'b',observedAt:'2026-12-01',goals:4})])[0];assert.equal(latest.goals,4)
})
test('cached goalkeeper metrics require exact provider identity, birth date and valid source fields',()=>{
 const [r]=cached();assert.equal(r.saves,7);assert.equal(r.goalsConceded,1);assert.equal(r.penaltiesSaved,0);assert.equal(r.rating,7.25);assert.equal(r.yellowCards,0);assert.equal(r.duels,null);assert(!('passAccuracy' in r));assert.equal(r.observedAt,'2026-12-23T10:00:00.000Z')
 assert.deepEqual(cachedRealStatistics(raw,{apiId:101,birthDate:'2000-01-01'},date,digest),[]);assert.deepEqual(cachedRealStatistics(raw,{apiId:100,birthDate:'2001-01-01'},date,digest),[])
 const invalid=structuredClone(raw);Object.assign(invalid.statistics[0].games,{appearances:9});assert.deepEqual(cachedRealStatistics(invalid,{apiId:100,birthDate:'2000-01-01'},date,digest),[])
})
test('older caches cannot overwrite newer verified data or disagreeing legacy totals',()=>{
 const base={...row({id:'native',goals:4,observedAt:'2026-12-24T10:00:00Z'}),position:'Goalkeeper',source:'API-Football',coverage:'partial'} as RealStatisticView
 assert.equal(mergeRealStatisticObservations([base],cached())[0].goals,4)
 assert.equal(mergeRealStatisticObservations([{...base,observedAt:null}],cached())[0].goals,4)
 const compatible={...base,goals:0,observedAt:null};const merged=mergeRealStatisticObservations([compatible],cached())[0];assert.equal(merged.id,'native');assert.equal(merged.saves,7)
})
test('legacy scores require provenance and empty appearances do not become a fabricated rating',()=>{
 const legacy=projectRealStatistics([{...row(),position:'Midfielder',rating:8}]);assert.equal(legacy[0].rating,undefined);assert.equal(publicSeasonStatistics(legacy)[0].rating,undefined)
})
test('statistics filters survive canonical navigation, language switches and replacement links',()=>{
 const href=compareHref('en',['a','b'],{context:'REAL',statSeason:'2026:CROSS_YEAR',statMode:'per90',statA:'source:a',statB:'source:b'})
 const route=workspaceRoute(href)!;assert(route);const q=new URL('https://example.test'+route.href).searchParams;assert.equal(q.get('statMode'),'per90');assert.equal(q.get('statB'),'source:b');assert.equal(q.get('statSeason'),'2026:CROSS_YEAR')
 assert(!workspaceRoute('/comparar?context=REAL&statA=%3Cscript%3E')?.href.includes('statA'))
})
for(const locale of ['pt','en'] as const)test(`${locale}: real comparison renders ratings, zeros and correct best-result bars without Game overall`,()=>{
 const component=loadCatalogModule<typeof import('../../../app/components/RealComparisonStatistics')>('app/components/RealComparisonStatistics.tsx',{'next/navigation':{useRouter:()=>({replace:()=>{}}),useSearchParams:()=>new URLSearchParams('statMode=per90')}}).default
 const html=renderToStaticMarkup(createElement(component,{locale,players:[{id:'a',name:'One',position:'GOL',rows:[row({rating:7.25,saves:7,goalsConceded:0})]},{id:'b',name:'Two',position:'GOL',rows:[row({rating:null,saves:2,goalsConceded:1})]}]}))
 assert.match(html,/data-stat="rating"/);assert.match(html,/data-value="7.25"/);assert.match(html,/data-value="0"/);assert.match(html,/comparisonStatBar/);assert.match(html,/—/);assert.doesNotMatch(html,/OVR EA|comparisonRadar|PlayStyles|FC IQ/)
})

test('matching cache observation at the same source instant can supply goalkeeper fields without changing known values',()=>{
 const source=cached()[0],stored={...source,id:'stored',saves:undefined,goalsConceded:undefined}
 const merged=mergeRealStatisticObservations([stored],[source])[0];assert.equal(merged.id,'stored');assert.equal(merged.saves,7);assert.equal(merged.rating,stored.rating)
 const conflict={...source,rating:8};assert.equal(mergeRealStatisticObservations([stored],[conflict])[0].rating,stored.rating)
})

test('even a newer cache cannot blank an already available metric',()=>{
 const stored=cached()[0],partial={...stored,passes:null,observedAt:'2026-12-24T10:00:00Z'}
 assert.equal(mergeRealStatisticObservations([stored],[partial])[0].passes,50)
})
