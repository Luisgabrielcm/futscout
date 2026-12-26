import test from 'node:test'
import assert from 'node:assert/strict'
import {decisiveFinal,deduplicateTrophies,trophyRecord,reviewedTrophyTiebreak} from '../../../lib/clubTrophies'
import {currentTrophyMembers} from '../../../services/clubTrophyPublication'
import type {PoolClient} from 'pg'
import {readClubTrophies} from '../../../services/clubTrophyRead'
import {projectClubTrophies,type TrophyPlan} from '../../../lib/clubTrophyPublication'
import {catalogueDigest} from '../../../lib/indexedCatalogueRead'
import {officialTrophyDecision} from '../../../lib/clubTrophyOfficial'
import {competitionHash} from '../../../lib/clubCompetitionIntegrity'
import type {Prisma} from '../../../app/generated/prisma/client'
import {prepareClubSeason} from '../../../lib/clubRealSeason'
import {trophiesFromCupSeason} from '../../../lib/clubTrophyCup'

// Synthetic unit cases; these fixtures are never source evidence or production inputs.
const match=(id=1,home=1,away=2,h=2,a=0,status='FT')=>({fixture:{id,date:`2025-05-${String(id+10).padStart(2,'0')}T18:00:00Z`,status:{short:status}},league:{id:2,season:2024,round:'Final'},teams:{home:{id:home,name:'Home'},away:{id:away,name:'Away'}},goals:{home:h,away:a}})
const record=(result:'CHAMPION'|'RUNNER_UP'='CHAMPION',teamId=1)=>trophyRecord({teamId,teamName:'Example',competitionKey:'example',competitionName:'Example cup',category:'DOMESTIC',titleKind:'CUP',season:2024,edition:'2024/25',phase:'FINAL',result,collectedAt:'2025-05-30T00:00:00Z',evidence:[{provider:'TEST',source:'synthetic-unit-fixture',hash:'a'.repeat(64),fetchedAt:'2025-05-30T00:00:00Z'}],decision:{rule:'TEST',fixtures:[1]}})
test('a decisive single final proves a winner, not a conference or annual ranking',()=>{
  assert.deepEqual(decisiveFinal([match()]),{winner:1,runnerUp:2})
  assert.equal(decisiveFinal([match(1,1,2,0,0)]),null)
  assert.equal(decisiveFinal([match(1,1,2,2,0,'PST')]),null)
  assert.equal(decisiveFinal([match(),match()]),null)
})
test('a two-legged final uses aggregate goals and keeps shootout goals separate',()=>{
  assert.deepEqual(decisiveFinal([match(1,1,2,2,0),match(2,2,1,1,0)]),{winner:1,runnerUp:2})
  const second={...match(2,2,1,2,0,'PEN'),score:{penalty:{home:3,away:4}}}
  assert.deepEqual(decisiveFinal([match(1,1,2,2,0),second]),{winner:1,runnerUp:2})
  assert.equal(decisiveFinal([match(1,1,2,2,0),{...second,score:{penalty:{home:4,away:4}}}]),null)
  assert.equal(decisiveFinal([match(),match(2,1,2)]),null)
})
test('a winner flag conflicting with the final result blocks the claim',()=>{
  const m=match();assert.equal(decisiveFinal([{...m,teams:{...m.teams,home:{...m.teams.home,winner:false}}}]),null)
})
test('same title is counted once across sources; conflicting winners are rejected',()=>{
  const first=record(),{version:_v,id:_id,achievementKey:_a,...facts}=first;void _v;void _id;void _a
  const second=trophyRecord({...facts,evidence:[{...facts.evidence[0],provider:'SECOND',hash:'b'.repeat(64)}]})
  const merged=deduplicateTrophies([first,second]);assert.equal(merged.length,1);assert.equal(merged[0].evidence.length,2)
  assert.throws(()=>deduplicateTrophies([first,record('CHAMPION',2)]),/TROPHY_WINNER_CONFLICT/)
  assert.throws(()=>deduplicateTrophies([{...first,season:2023}]),/DIGEST_CHANGED/)
})
test('runner-up remains distinct from a title and projections never invent an empty total',()=>{
  const member={id:'club',eaClubId:'1',providerTeamId:1,identityPublicationId:'cp-'+'a'.repeat(64)}
  const plan={records:[record('RUNNER_UP')],state:'CONFIRMED',competitionKey:'example',season:2024} as TrophyPlan
  const projection=projectClubTrophies(plan,member)
  assert.equal(projection.records.filter(r=>r.result==='CHAMPION').length,0)
  assert.equal(projection.records[0].result,'RUNNER_UP')
  assert(!('total' in projection))
  assert.equal(projectClubTrophies({...plan,state:'REVIEW_REQUIRED'},member).records.length,0)
})
test('official evidence is pinned to the actual captured bytes, not a caller assertion',()=>{
  assert.throws(()=>officialTrophyDecision({kind:'OFFICIAL',reviewId:'ucl-2024-final',raw:'invented claim',fetchedAt:'2026-12-24T00:00:00Z'}),/EVIDENCE_CHANGED/)
})
test('reader follows the selected projection and rollback without retaining a stale shared cache',async()=>{
  const club={id:'club',eaClubId:'1',providerTeamId:1,identityPublicationId:'cp-'+'a'.repeat(64)}
  let records=[record()]
  const tx={$queryRaw:async()=>{const payload=JSON.stringify({version:1,club,records,reviewedEditions:[]});return [{payload,payload_digest:catalogueDigest(payload)}]}} as unknown as Prisma.TransactionClient
  assert.equal((await readClubTrophies(tx,'club')).records.length,1)
  records=[];assert.equal((await readClubTrophies(tx,'club')).records.length,0)
  records=[record()];assert.equal((await readClubTrophies(tx,'club')).records[0].id,record().id)
  await assert.rejects(readClubTrophies(tx,'other-club'),/IDENTITY_CHANGED/)
})
test('reader rejects corrupted projection bytes',async()=>{
  const tx={$queryRaw:async()=>[{payload:'{}',payload_digest:competitionHash('different')}]} as unknown as Prisma.TransactionClient
  await assert.rejects(readClubTrophies(tx,'club'),/PROJECTION_CORRUPTED/)
})

test('a reviewed cup edition needs its completed final and an observation after its end',()=>{
  const club={id:'synthetic-club',slug:'synthetic-club',externalId:'1',apiFootballId:541,leagueId:'synthetic-league'},metadata={errors:[],results:1,paging:{current:1,total:1},response:[{league:{id:2,name:'UEFA Champions League',type:'Cup'},country:{name:'World'},seasons:[{year:2026,start:'2026-09-01',end:'2027-06-05'}]}]}
  const raw={...match(1,541,529),fixture:{id:1,date:'2027-06-05T19:00:00Z',timestamp:1812222000,status:{short:'FT'}},league:{id:2,season:2026,round:'Final'}}
  const make=(date:string,status='FT',round='Final')=>prepareClubSeason({club,season:2026,primaryPublicationId:'cp-'+'a'.repeat(64),observations:[{providerLeagueId:2,season:2026,metadata,fixtures:[{...raw,fixture:{...raw.fixture,status:{short:status}},league:{...raw.league,round}}],fetchedAt:date,sourceHash:competitionHash(raw)}]}).plan
  const final=make('2027-06-06T00:00:00Z'),proved=trophiesFromCupSeason(final,final.snapshots[0].id)
  assert.equal(proved.state,'CONFIRMED');assert.equal(proved.records[0].teamId,541);assert.equal(proved.records[0].category,'CONTINENTAL')
  for(const pending of [make('2027-06-06T00:00:00Z','NS'),make('2027-06-06T00:00:00Z','FT','League Stage - 8'),make('2027-06-05T18:00:00Z')])assert.equal(trophiesFromCupSeason(pending,pending.snapshots[0].id).state,'UNPROVED')
  const early=prepareClubSeason({club,season:2026,primaryPublicationId:'cp-'+'a'.repeat(64),observations:[{providerLeagueId:2,season:2026,metadata,fixtures:[{...raw,fixture:{...raw.fixture,date:'2027-05-05T19:00:00Z'}}],fetchedAt:'2027-06-06T00:00:00Z',sourceHash:competitionHash('synthetic preliminary final')}]}).plan
  assert.deepEqual(trophiesFromCupSeason(early,early.snapshots[0].id).reasons,['CUP_FINAL_DATE_REQUIRES_REVIEW'])
})

test('the China title tiebreak is limited to its verified edition, IDs and two completed wins',()=>{
  const rows=[{rank:1,team:{id:21263,name:'source historical name'},points:52},{rank:2,team:{id:5648,name:'source name'},points:52}]
  const matches=[{...match(1,21263,5648),fixture:{...match().fixture,id:1523165},league:{id:169,season:2026,round:'Regular Season - 14'}},{...match(2,5648,21263,0,1),fixture:{...match().fixture,id:1523283},league:{id:169,season:2026,round:'Regular Season - 29'}}]
  assert(reviewedTrophyTiebreak(169,2026,rows,matches))
  assert.equal(reviewedTrophyTiebreak(169,2027,rows,matches),null)
  assert.equal(reviewedTrophyTiebreak(170,2026,rows,matches),null)
  assert.equal(reviewedTrophyTiebreak(169,2026,rows,[matches[0],{...matches[1],goals:{home:1,away:0}}]),null)
  assert.equal(reviewedTrophyTiebreak(169,2026,rows,[matches[0]]),null)
  assert.equal(reviewedTrophyTiebreak(169,2026,[...rows,{rank:3,team:{id:3,name:'third'},points:52}],matches),null)
})

test('verified Real aliases in different Game leagues remain separate projections of one achievement',async()=>{
  let params:unknown[]=[]
  const db={query:async(_sql:string,args:unknown[])=>{params=args;return {rows:[{id:'cp-'+'a'.repeat(64),club_id:'one',externalId:'1',binding:{apiFootballId:118,catalogLeagueId:'game-a'}},{id:'cp-'+'b'.repeat(64),club_id:'two',externalId:'2',binding:{apiFootballId:118,catalogLeagueId:'game-b'}}]}}} as unknown as PoolClient
  const members=await currentTrophyMembers(db,['one','two'],[118])
  assert.deepEqual(params,[['one','two'],[118]]);assert.equal(members.length,2)
  const plan={records:[record('CHAMPION',118)],state:'CONFIRMED',competitionKey:'example',season:2024} as TrophyPlan
  assert.equal(projectClubTrophies(plan,members[0]).records[0].achievementKey,projectClubTrophies(plan,members[1]).records[0].achievementKey)
})
