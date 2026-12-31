import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {readFileSync} from 'node:fs'
import * as overview from '../../../lib/clubOverview'
import {CLUB_TABS,resolveClubTab} from '../../../lib/i18n/clubExperience'
import {clubCampaignMilestones,hasClubCampaignHighlights} from '../../../lib/clubCampaignMilestones'
import type {VerifiedClubCompetition} from '../../../lib/clubRealSeason'
import type {FixtureRow} from '../../../lib/clubCompetitionSnapshot'
import type {PitchPlayer} from '../../../lib/clubPitchLayout'
import type {TrophyRecord} from '../../../lib/clubTrophies'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'

const match=(id:number,date:string,status:string,goals:number|null=1):FixtureRow=>({id,date,homeId:1,awayId:2,home:'Long home name',away:'Long away name',homeGoals:goals,awayGoals:goals,status,round:'Final',isHome:true,opponent:'Long away name'})
const competition=(fixtures:FixtureRow[],final=false):VerifiedClubCompetition=>({providerLeagueId:10,season:2026,name:'Cup',type:'Cup',fetchedAt:new Date('2026-12-01'),fixtures,edition:'2026',snapshotId:'private-test',withheld:0,final})
test('navigation exposes six ordered tabs and sends retired URLs to overview',()=>{
  assert.deepEqual(CLUB_TABS,['overview','squad','standings','fixtures','trophies','history'])
  for(const tab of CLUB_TABS)assert.equal(resolveClubTab(tab),tab)
  assert.equal(resolveClubTab('statistics'),'overview')
  assert.equal(resolveClubTab('references'),'overview')
})
test('matches are bounded, chronological and exclude cancelled, future results and finished-edition fixtures',()=>{
  const c=competition([match(1,'2026-11-01','FT'),match(2,'2026-11-02','CANC'),match(3,'2027-01-01','NS',null),match(4,'2027-01-02','FT')])
  const result=overview.clubOverviewMatches(1,[c],new Date('2026-12-01'))
  assert.deepEqual(result.upcoming.map(m=>m.id),[3]);assert.deepEqual(result.results.map(m=>m.id),[1])
  assert.equal(overview.clubOverviewMatches(1,[{...c,final:true}],new Date('2026-12-01')).upcoming.length,0)
  assert.deepEqual(overview.clubOverviewMatches(null,[c],new Date()),{upcoming:[],results:[]})
})
test('standings refer only to the selected identity; cup stages are not invented rankings',()=>{
  const c=competition([match(1,'2027-01-01','NS',null)])
  const stage=overview.clubOverviewStandings(1,[c])[0];assert.equal(stage.row,null);assert.equal(stage.stage,'Final')
  assert.deepEqual(overview.clubOverviewStandings(null,[c]),[])
})
test('only the primary league receives a standings zone accent',()=>{
  const row={teamId:1,team:'Club',rank:4,played:6,wins:5,draws:0,losses:1,goalsFor:10,goalsAgainst:1,goalDifference:9,points:15,description:'Promotion - Europa League'}
  const league={...competition([]),name:'Domestic league',type:'League' as const,standings:[{label:'League',rows:[row]}]}
  const europa={...competition([]),providerLeagueId:20,name:'Europa League',standings:[{label:'League stage',rows:[row]}]}
  const html=renderToStaticMarkup(createElement(components.ClubOverviewSummaries,{locale:'pt',name:'Club',facts:{founded:null,stadium:null},competitions:[league,europa],primaryLeagueId:10,teamId:1,records:[],href:tab=>`/pt/clubes/club?tab=${tab}`,now:new Date('2026-12-01')}))
  assert.equal((html.match(/data-zone="europa"/g)??[]).length,1)
  assert.match(html,/Domestic league/)
  assert.match(html,/Europa League/)
})
test('officially reviewed Villarreal semifinals remain distinct from titles and expose only public facts',()=>{
  const campaigns=clubCampaignMilestones('483')
  assert.deepEqual(campaigns.map(item=>item.edition),['2021/22','2015/16','2010/11','2007/08','2005/06','2003/04'])
  assert.deepEqual(clubCampaignMilestones('unknown'),[])
  assert.equal(hasClubCampaignHighlights('483'),true)
  assert.equal(hasClubCampaignHighlights('unknown'),false)
  assert.doesNotMatch(JSON.stringify(campaigns),/uefa\.com|70691|483/)
  const history=renderToStaticMarkup(createElement(components.ClubHistory,{locale:'pt',name:'Villarreal CF',facts:{founded:null,stadium:null},records:[],campaigns,showCampaignHighlights:true}))
  assert.match(history,/Semifinalista/)
  assert.match(history,/2021\/22/)
  assert.match(history,/2005\/06/)
  const compact=renderToStaticMarkup(createElement(components.ClubHistory,{locale:'en',name:'Villarreal CF',facts:{founded:null,stadium:null},records:[],campaigns,showCampaignHighlights:true,compact:true}))
  assert.match(compact,/Semi-finalist/)
  assert.match(compact,/2021\/22/)
  assert.doesNotMatch(compact,/2005\/06/)
})
test('reviewed Bournemouth campaigns include league placements without counting titles',()=>{
  const campaigns=clubCampaignMilestones('1943')
  assert.equal(hasClubCampaignHighlights('1943'),true)
  assert.deepEqual(campaigns.map(item=>item.edition),['2025/26','2021/22','2016/17'])
  assert.doesNotMatch(JSON.stringify(campaigns),/premierleague\.com|afcb\.co\.uk|1943/)
  const pt=renderToStaticMarkup(createElement(components.ClubHistory,{locale:'pt',name:'AFC Bournemouth',facts:{founded:null,stadium:null},records:[],campaigns,showCampaignHighlights:true}))
  assert.match(pt,/6º lugar.*Premier League.*2025\/26/)
  assert.match(pt,/Vice-campeão.*Championship.*2021\/22/)
  assert.match(pt,/9º lugar.*Premier League.*2016\/17/)
  const en=renderToStaticMarkup(createElement(components.ClubHistory,{locale:'en',name:'AFC Bournemouth',facts:{founded:null,stadium:null},records:[],campaigns,showCampaignHighlights:true}))
  assert.match(en,/6th place.*Premier League.*2025\/26/)
  assert.match(en,/Runner-up.*Championship.*2021\/22/)
  const runner={achievementKey:'verified-championship',result:'RUNNER_UP',competitionName:'EFL Championship',season:2021,edition:'2021/22'} as TrophyRecord
  const deduplicated=renderToStaticMarkup(createElement(components.ClubHistory,{locale:'en',name:'AFC Bournemouth',facts:{founded:null,stadium:null},records:[runner],campaigns,showCampaignHighlights:true}))
  assert.equal((deduplicated.match(/2021\/22/g)??[]).length,1)
})
test('Brighton and Brentford have distinct verified campaigns in PT/EN and no source metadata in the UI',()=>{
  const brighton=clubCampaignMilestones('1808'),brentford=clubCampaignMilestones('1925')
  assert.equal(hasClubCampaignHighlights('1808'),true)
  assert.equal(hasClubCampaignHighlights('1925'),true)
  assert.deepEqual(brighton.map(item=>[item.edition,item.competitionName]),[['2022/23','FA Cup'],['2022/23','Premier League'],['2018/19','FA Cup'],['1982/83','FA Cup']])
  assert.deepEqual(brentford.map(item=>item.edition),['2022/23','2020/21'])
  assert.doesNotMatch(JSON.stringify([...brighton,...brentford]),/thefa\.com|premierleague\.com|brentfordfc\.com|1808|1925/)
  const b=renderToStaticMarkup(createElement(components.ClubHistory,{locale:'pt',name:'Brighton',facts:{founded:null,stadium:null},records:[],campaigns:brighton,showCampaignHighlights:true}))
  assert.equal((b.match(/Semifinalista/g)??[]).length,2)
  assert.match(b,/6º lugar.*Premier League.*2022\/23/)
  assert.match(b,/Vice-campeão.*FA Cup.*1982\/83/)
  const e=renderToStaticMarkup(createElement(components.ClubHistory,{locale:'en',name:'Brentford',facts:{founded:null,stadium:null},records:[],campaigns:brentford,showCampaignHighlights:true}))
  assert.match(e,/9th place.*Premier League.*2022\/23/)
  assert.match(e,/Semi-finalist.*EFL Cup.*2020\/21/)
})

test('Fulham and Middlesbrough extend individual campaign review without making runner-up titles',()=>{
  for(const [ea,edition,name] of [['144','2009/10','Fulham'],['12','2005/06','Middlesbrough']]){
    assert.equal(hasClubCampaignHighlights(ea),true)
    const campaigns=clubCampaignMilestones(ea)
    assert.equal(campaigns.length,1);assert.equal(campaigns[0].stage,'RUNNER_UP');assert.equal(campaigns[0].edition,edition)
    const html=renderToStaticMarkup(createElement(components.ClubHistory,{locale:'en',name,facts:{founded:null,stadium:null},records:[],campaigns,showCampaignHighlights:true}))
    assert.match(html,/Runner-up/);assert(html.includes(edition));assert.doesNotMatch(html,/uefa\.com|editorialReason|EA_ID/)
  }
})

test('history identifies Real facts separately from the Game name and preserves dated season context',()=>{
 const html=renderToStaticMarkup(createElement(components.ClubHistory,{locale:'en',name:'Synthetic Game alias',facts:{founded:1908,stadium:'Verified stadium',realName:'Verified Real club'},records:[],currentCompetitions:[{name:'Verified league',edition:'2026/27',fetchedAt:new Date('2026-12-20T00:00:00Z')}]}))
 assert.match(html,/History · Real life/);assert.match(html,/Verified Real club was founded in 1908/)
 assert.doesNotMatch(html,/Synthetic Game alias was founded/)
 assert.match(html,/Recorded season participation/);assert.match(html,/2026\/27/);assert.match(html,/<time dateTime="2026-12-20T00:00:00.000Z"/)
 assert.match(html,/Current coach not yet verified/);assert.match(html,/Authorised kit images/)
 assert.doesNotMatch(html,/sourceHash|providerTeamId|sourceEvidence|\.private\.json/)
})
test('economics deduplicates identities, separates currencies and discloses incomplete coverage',()=>{
  const p=(id:string,value:number|null,currency='EUR',age:number|null=20)=>({id,marketValue:value,card:{age,marketCurrency:currency}} as PitchPlayer)
  const result=overview.clubOverviewEconomics([p('a',100),p('a',100),p('b',200,'USD',null),p('c',null)])
  assert.deepEqual(result.values,[{currency:'EUR',value:100},{currency:'USD',value:200}]);assert.equal(result.total,3)
  assert.equal(result.valueCoverage,2);assert.equal(result.ageCoverage,2);assert.equal(result.age,20)
  assert.deepEqual(overview.clubOverviewEconomics([]).values,[])
  assert.equal(overview.clubOverviewEconomics([]).age,null)
})
test('titles require champions, are deduplicated, and references suppress internal locators and query credentials',()=>{
  const record={achievementKey:'a',result:'CHAMPION',competitionKey:'cup',phase:'final',competitionName:'Cup',edition:'2026',evidence:[{source:'published-competition-snapshot'},{source:'https://official.test/history'},{source:'https://official.test/history?token=secret'},{source:'https://user:secret@official.test/'}]} as TrophyRecord
  assert.equal(overview.clubOverviewTitles([record,record,{...record,achievementKey:'b',result:'RUNNER_UP'}])[0].editions.length,1)
  assert.deepEqual(overview.clubPublicReferences([record]),['https://official.test/history'])
})
const components=loadCatalogModule<typeof import('../../../app/components/ClubOverviewPanels')>('app/components/ClubOverviewPanels.tsx',{
  '../../lib/clubOverview':overview,
  './ClubMultiCompetition':{competitionRound:(value:string|null)=>value??'—'},
  './ClubOverviewPanels.module.css':new Proxy({},{get:(_target,key)=>String(key)}),
})
const trophyComponents=loadCatalogModule<typeof import('../../../app/components/ClubTrophies')>('app/components/ClubTrophies.tsx',{
  './ClubTrophies.module.css':new Proxy({},{get:(_target,key)=>String(key)}),
})
for(const locale of ['pt','en'] as const)test(`${locale}: group champions remain explicitly qualified in both titles and overview`,()=>{
  const r={achievementKey:'group',result:'CHAMPION',competitionKey:'regional',competitionName:'National 2',category:'DOMESTIC',phase:'GROUP_C',titleScope:'GROUP',groupName:'C',edition:'2023/24',season:2023} as TrophyRecord
  const html=renderToStaticMarkup(createElement(trophyComponents.ClubTrophies,{locale,records:[r]}))
  assert.match(html,locale==='pt'?/Campeão do grupo C/:/Group champion C/)
  assert.match(overview.clubOverviewTitles([r],locale)[0].name,locale==='pt'?/Campeão do grupo C/:/Group champion C/)
})
for(const locale of ['pt','en'] as const)test(`${locale}: coach announcements, vacancies and dated evidence do not imply a hiring date`,()=>{
  const render=(status:import('../../../lib/clubHistoryAdmission').CoachStatus,name:string|null)=>renderToStaticMarkup(createElement(components.ClubCoachHistory,{locale,coach:{name,status,sourceDate:null,asOf:'2026-12-31T00:00:00Z'}}))
  assert.match(render('ANNOUNCED_2027','Coach'),/2027/)
  assert.match(render('VACANT',null),locale==='pt'?/vago/:/vacant/)
  assert.match(render('SUCCESSOR_UNPROVED',null),locale==='pt'?/sucessor ainda não comprovado/:/successor not yet verified/)
  assert.match(render('ANNOUNCED_DEPARTURE','Coach'),locale==='pt'?/efetivação ainda não comprovada/:/effective date not yet verified/)
  assert.doesNotMatch(render('REPORTED_CURRENT','Coach'),/contratado|hired|sha256|sourceEvidence/i)
})
for(const locale of ['pt','en'] as const)test(`${locale}: titles show champions only and verified runners-up appear in history`,()=>{
  const base={achievementKey:'title',result:'CHAMPION',competitionKey:'league',competitionName:'League',category:'DOMESTIC',phase:'CHAMPIONSHIP',edition:'2025/26',season:2025} as TrophyRecord
  const runner={...base,achievementKey:'runner',result:'RUNNER_UP' as const,competitionKey:'cup',competitionName:'Cup',edition:'2024/25',season:2024}
  const titles=renderToStaticMarkup(createElement(trophyComponents.ClubTrophies,{locale,records:[base,runner]}))
  const history=renderToStaticMarkup(createElement(components.ClubHistory,{locale,name:'Club',facts:{founded:null,stadium:null},records:[base,runner],showCampaignHighlights:true}))
  assert.match(titles,/League/)
  assert.doesNotMatch(titles,/Cup|runner-up|Vice-campeonato/)
  assert.match(history,/Cup/)
  assert.match(history,locale==='pt'?/Vice-campeão/:/Runner-up/)
  assert.doesNotMatch(history,/League/)
  const noTitles=renderToStaticMarkup(createElement(trophyComponents.ClubTrophies,{locale,records:[runner]}))
  assert.match(noTitles,locale==='pt'?/Nenhum registro de título comprovado neste acervo/:/No verified title record in this archive/)
  assert.match(titles,locale==='pt'?/não representam necessariamente o total histórico/:/do not necessarily represent the club’s historical total/)
  assert.doesNotMatch(noTitles,/0 titles|never won|nunca ganhou|não tem títulos/)
  assert.doesNotMatch(noTitles,/Cup/)
})

test('title editions are presented newest first without changing the input archive',()=>{
  const base={result:'CHAMPION',competitionKey:'league',competitionName:'League',category:'DOMESTIC',phase:'CHAMPIONSHIP'} as TrophyRecord
  const records=[{...base,edition:'2000/01',season:2000},{...base,edition:'2025/26',season:2025}]
  const html=renderToStaticMarkup(createElement(trophyComponents.ClubTrophies,{locale:'en',records}))
  assert(html.indexOf('2025/26')<html.indexOf('2000/01'))
  assert.equal(records[0].season,2000)
})

for(const locale of ['pt','en'] as const)test(`${locale}: Game-only identities do not receive invented Real history or titles`,()=>{
  const history=renderToStaticMarkup(createElement(components.ClubHistory,{locale,name:'Game identity',facts:{founded:null,stadium:null},records:[],realApplicable:false}))
  const titles=renderToStaticMarkup(createElement(trophyComponents.ClubTrophies,{locale,records:[],realApplicable:false}))
  assert.match(history+titles,locale==='pt'?/exclusiva do EA SPORTS FC/:/exclusive to EA SPORTS FC/)
  assert.doesNotMatch(history+titles,/never won|nunca ganhou|0 titles|Treinador atual/)
})

test('generic competition labels follow the requested locale without renaming official brands',()=>{
  const record={achievementKey:'a',result:'CHAMPION',competitionKey:'league',competitionName:'Campeonato Austríaco',category:'DOMESTIC',phase:'CHAMPIONSHIP',edition:'2025/26',season:2025} as TrophyRecord
  const en=renderToStaticMarkup(createElement(trophyComponents.ClubTrophies,{locale:'en',records:[record]}))
  const pt=renderToStaticMarkup(createElement(trophyComponents.ClubTrophies,{locale:'pt',records:[record]}))
  assert.match(en,/Austrian Championship/);assert.doesNotMatch(en,/Campeonato Austríaco/)
  assert.match(pt,/Campeonato Austríaco/)
})
test('major clubs omit placement highlights while reviewed smaller clubs show the complete history',()=>{
  const base={achievementKey:'runner',result:'RUNNER_UP',competitionKey:'cup',competitionName:'Cup',category:'CONTINENTAL',phase:'final',edition:'2023/24',season:2023} as TrophyRecord
  const records=Array.from({length:4},(_,index)=>({...base,achievementKey:`runner-${index}`,edition:`20${20+index}/${21+index}`,season:2020+index}))
  for(const name of ['Real Madrid','Milan','Barcelona']){
    const html=renderToStaticMarkup(createElement(components.ClubHistory,{locale:'pt',name,facts:{founded:1900,stadium:'Estádio'},records,campaigns:clubCampaignMilestones('unknown')}))
    assert.doesNotMatch(html,/Campanhas de destaque|Vice-campeão|Semifinalista/)
  }
  const full=renderToStaticMarkup(createElement(components.ClubHistory,{locale:'pt',name:'Smaller club',facts:{founded:null,stadium:null},records,showCampaignHighlights:true}))
  assert.equal((full.match(/Vice-campeão/g)??[]).length,4)
  const compact=renderToStaticMarkup(createElement(components.ClubHistory,{locale:'pt',name:'Smaller club',facts:{founded:null,stadium:null},records,showCampaignHighlights:true,compact:true}))
  assert.equal((compact.match(/Vice-campeão/g)??[]).length,1)
})
for(const locale of ['pt','en'] as const){
  test(`${locale}: missing history, economics and sources are explicit; no invented facts or technical envelopes`,()=>{
    const facts={founded:null,stadium:null}
    const info=renderToStaticMarkup(createElement(components.ClubInformation,{locale,facts,country:'Country',league:'League',players:[]}))
    assert.match(info,locale==='pt'?/Não informado/:/Not available/)
    const history=renderToStaticMarkup(createElement(components.ClubHistory,{locale,facts,name:'Club',records:[]}))
    assert.match(history,locale==='pt'?/ainda não disponíveis/:/not available yet/)
    const references=renderToStaticMarkup(createElement(components.ClubReferences,{locale,records:[]}))
    assert.match(references,new RegExp(`/${locale}/creditos`))
    const html=renderToStaticMarkup(createElement(components.ClubOverviewSummaries,{locale,facts,name:'Club',competitions:[],teamId:null,records:[],href:tab=>`/${locale}/clubes/club?tab=${tab}&membershipContext=GAME`,now:new Date('2026-12-01')}))
    assert.equal((html.match(/club-summary-/g)??[]).length,10)
    for(const tab of ['standings','fixtures','trophies','history'])assert(html.includes(`tab=${tab}&amp;membershipContext=GAME`))
    assert.doesNotMatch(html+history+references,/sourceHash|snapshotId|private-test|API-FOOTBALL|undefined|NaN/)
  })
}
test('layout remains scoped; full lineup is compact and remains responsive without hiding players',()=>{
  const css=readFileSync('app/components/ClubOverviewPage.module.css','utf8')
  assert.match(css,/grid-template-columns:minmax\(0,1\.4fr\) minmax\(0,1fr\)/)
  assert.match(css,/@media\(max-width:800px\)/)
  assert.doesNotMatch(css,/overflow:\s*hidden|height:\s*\d+px[^}]*clubPitchPlayer/)
  const page=readFileSync('app/[locale]/clubes/[slug]/page.tsx','utf8')
  assert.match(page,/getClubProfileFacts\(club\)/);assert.match(page,/ClubSquad/);assert.match(page,/DirectoryPagination/)
  assert.doesNotMatch(page,/\.filter\(value=>value!==/)
})

for(const locale of ['pt','en'] as const)test(`${locale}: summaries expose verified sporting indicators, identity links and the viewed team's result`,()=>{
  const row={teamId:1,team:'Club',rank:4,played:12,wins:7,draws:3,losses:2,goalsFor:20,goalsAgainst:10,goalDifference:10,points:24}
  const c={...competition([{...match(1,'2026-11-20T12:00:00Z','FT'),homeGoals:0,awayGoals:2}]),
    standings:[{label:'Equivalent league label',rows:[row]}],clubPaths:{1:'/clubes/verified?membershipContext=REAL'}}
  const html=renderToStaticMarkup(createElement(components.ClubOverviewSummaries,{locale,name:'Club',facts:{founded:null,stadium:null},competitions:[c],teamId:1,records:[],href:tab=>`/${locale}/clubes/club?tab=${tab}`,now:new Date('2026-12-01')}))
  assert.match(html,/data-outcome="loss"/)
  assert.match(html,locale==='pt'?/D · Derrota/:/L · Loss/)
  assert.match(html,/24/);assert.match(html,/Goal diff\.|Saldo/)
  assert.doesNotMatch(html,/Equivalent league label/,'a single full table does not repeat its league label')
  assert.match(html,new RegExp(`/${locale}/clubes/verified\\?membershipContext=REAL`))
  assert.match(html,/brandAssetFallback/,'missing assets keep the shared fallback rather than a guessed image')
  assert.doesNotMatch(html,/snapshotId|private-test|sourceEvidence/)
})
