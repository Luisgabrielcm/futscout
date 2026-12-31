import assert from 'node:assert/strict'
import {test} from 'node:test'
import {competitionHash} from '../../../lib/clubCompetitionIntegrity'
import {clubHistorySupplementReader,validateClubHistorySupplement,historicalTitleDisplay,type ClubHistorySupplement} from '../../../lib/clubHistoryAdmission'
import {deduplicateTrophies} from '../../../lib/clubTrophies'

function seal(a:Omit<ClubHistorySupplement,'digest'>):ClubHistorySupplement{return {...a,digest:competitionHash(a)}}
function fixture(){return seal({version:1,kind:'ADMITTED_CLUB_HISTORY_SUPPLEMENT',publicEaIds:['9001','9002'],
 policies:[{url:'https://en.wikipedia.org/wiki/Synthetic_club',kind:'ENCYCLOPEDIA',uses:['IDENTITY','TITLE','COACH'],reuse:'CC_BY_SA_FACTS',credit:'Synthetic contributors',licenceUrl:'https://creativecommons.org/licenses/by-sa/4.0/'}],
 sources:[{url:'https://en.wikipedia.org/wiki/Synthetic_club',sha256:'a'.repeat(64),fetchedAt:'2026-12-31T00:00:00Z',policy:0}],
 clubs:[{eaClubId:'9001',name:'Synthetic Club',country:'England',providerTeamId:null,catalogue:{id:'club-one',slug:'synthetic',apiFootballId:null,leagueId:'game-league'},identitySources:[0],
 titles:[{competitionKey:'synthetic-competition',competitionName:'Synthetic Cup',country:'England',category:'DOMESTIC',titleKind:'CUP',season:2025,edition:'2025/26',phase:'CHAMPIONSHIP',scope:'OVERALL',source:0,factHash:'b'.repeat(64),result:'CHAMPION'}],
 coach:{name:'Synthetic Coach',status:'ANNOUNCED_2027',source:0,sourceDate:null,asOf:'2026-12-31T00:00:00Z'}}]})}
const reseal=(a:ClubHistorySupplement)=>{const {digest:_,...body}=a;void _;return seal(body)}

test('EA-only historical identity does not invent a provider ID or match a namesake',()=>{
 const a=fixture(),read=clubHistorySupplementReader(a,a.publicEaIds,a.digest),club={...a.clubs[0].catalogue,externalId:'9001'}
 const result=read(club,null)!;assert.equal(result.titles[0].teamId,null);assert.equal(result.titles[0].eaClubId,'9001')
 assert.equal(read({...club,externalId:'9002'},null),null);assert.equal(read({...club,slug:'namesake'},null),null)
 assert.equal(read({...club,apiFootballId:123},123),null);assert.equal(read({...club,leagueId:'other'},null),null)
 assert.equal(result.facts.coach?.status,'ANNOUNCED_2027');assert.equal(result.facts.coach?.sourceDate,null)
 assert.doesNotMatch(JSON.stringify(result.facts),/sha256|factHash|policy|licence|sourceContext/)
})
test('source URL, permitted use, scope and exact release digest fail closed',()=>{
 const a=fixture();assert.throws(()=>validateClubHistorySupplement({...a,digest:'c'.repeat(64)},a.publicEaIds,a.digest),/DIGEST_CHANGED/)
 assert.throws(()=>validateClubHistorySupplement(a,['9001'],a.digest),/PUBLIC_SCOPE_CHANGED/)
 const changed=structuredClone(a);changed.sources[0].url='https://en.wikipedia.org/wiki/Other_club';const b=reseal(changed)
 assert.throws(()=>validateClubHistorySupplement(b,b.publicEaIds,b.digest),/SOURCE_NOT_ADMITTED/)
 const wrongUse=structuredClone(a);wrongUse.policies[0].uses=['IDENTITY'];const c=reseal(wrongUse)
 assert.throws(()=>validateClubHistorySupplement(c,c.publicEaIds,c.digest),/SOURCE_USE_NOT_ADMITTED/)
 const extra=structuredClone(a);extra.policies.push({...extra.policies[0],url:'https://en.wikipedia.org/wiki/Unreviewed'})
 assert.throws(()=>validateClubHistorySupplement(reseal(extra),a.publicEaIds,a.digest),/DIGEST_CHANGED/)
})
test('a group championship requires an explicit phase and visible PT/EN group label',()=>{
 const a=fixture(),t=a.clubs[0].titles[0];t.phase='GROUP_C';t.scope='GROUP';t.groupName='C';const b=reseal(a)
 const r=clubHistorySupplementReader(b,b.publicEaIds,b.digest)({...b.clubs[0].catalogue,externalId:'9001'},null)!.titles[0]
 assert.match(historicalTitleDisplay(r,'pt'),/Campeão do grupo C/);assert.match(historicalTitleDisplay(r,'en'),/Group champion C/)
 delete t.groupName;const bad=reseal(a);assert.throws(()=>validateClubHistorySupplement(bad,bad.publicEaIds,bad.digest),/EDITION_UNPROVED/)
})
test('different EA-only winners conflict, while duplicate evidence does not create another title',()=>{
 const a=fixture(),club={...a.clubs[0].catalogue,externalId:'9001'},read=clubHistorySupplementReader(a,a.publicEaIds,a.digest),records=read(club,null)!.titles
 assert.equal(deduplicateTrophies([...records,...records]).length,1)
 const b=structuredClone(a);b.clubs.push({...structuredClone(b.clubs[0]),eaClubId:'9002',catalogue:{...b.clubs[0].catalogue,id:'club-two',slug:'other'}});const sealed=reseal(b)
 assert.throws(()=>validateClubHistorySupplement(sealed,sealed.publicEaIds,sealed.digest),/WINNER_CONFLICT/)
})

test('a calendar-year title and the following split-year edition remain distinct',()=>{
 const a=fixture(),t=a.clubs[0].titles[0];t.edition='2005';t.season=2005
 a.clubs[0].titles.push({...t,edition:'2005/06',season:2006,factHash:'d'.repeat(64)})
 const b=reseal(a),records=clubHistorySupplementReader(b,b.publicEaIds,b.digest)({...b.clubs[0].catalogue,externalId:'9001'},null)!.titles
 assert.equal(records.length,2);assert.deepEqual(records.map(r=>r.edition),['2005/06','2005'])
 assert.notEqual(records[0].achievementKey,records[1].achievementKey)
})
test('future editions, non-champions and photographs are not admitted as title facts',()=>{
 for(const patch of [{edition:'2026/27',season:2026},{result:'RUNNER_UP'},{phase:'Promoted'},{country:'France'}]){
  const a=fixture();Object.assign(a.clubs[0].titles[0],patch);const b=reseal(a);assert.throws(()=>validateClubHistorySupplement(b,b.publicEaIds,b.digest),/EDITION_UNPROVED|COUNTRY_CONFLICT/)
 }
 const a=fixture();a.policies[0].uses.push('DIAGRAM');const b=reseal(a);assert.throws(()=>validateClubHistorySupplement(b,b.publicEaIds,b.digest),/PHOTOGRAPH_NOT_AUTHORISED/)
})
test('the consultation date never becomes an appointment date, and two Coelho identities remain independent',()=>{
 const a=fixture();a.clubs[0].coach!.name='Filipe Emanuel Curto Godinho Coelho';a.clubs[0].titles=[]
 a.clubs.push({...structuredClone(a.clubs[0]),eaClubId:'9002',catalogue:{...a.clubs[0].catalogue,id:'two',slug:'two'},coach:{...a.clubs[0].coach!,name:'Filipe Amaral Rino Coelho',status:'DATED_APPOINTMENT',sourceDate:'2026-04-01'}})
 const b=reseal(a),read=clubHistorySupplementReader(b,b.publicEaIds,b.digest)
 assert.equal(read({...b.clubs[0].catalogue,externalId:'9001'},null)!.facts.coach?.sourceDate,null)
 assert.notEqual(read({...b.clubs[0].catalogue,externalId:'9001'},null)!.facts.coach?.name,read({...b.clubs[1].catalogue,externalId:'9002'},null)!.facts.coach?.name)
})
