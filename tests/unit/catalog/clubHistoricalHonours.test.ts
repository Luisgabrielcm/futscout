import assert from 'node:assert/strict'
import {test} from 'node:test'
import {competitionHash} from '../../../lib/clubCompetitionIntegrity'
import {historicalHonoursReader,validateClubHistoricalHonours,type ClubHistoricalHonoursArchive} from '../../../lib/clubHistoricalHonours'
import {deduplicateTrophies} from '../../../lib/clubTrophies'

const seal=(input:Omit<ClubHistoricalHonoursArchive,'digest'>):ClubHistoricalHonoursArchive=>{
  const body={version:input.version,kind:input.kind,publicEaIds:input.publicEaIds,sources:input.sources,clubs:input.clubs}
  return {...body,digest:competitionHash(body)}
}
function fixture(){return seal({version:1,kind:'REVIEWED_CLUB_HISTORICAL_HONOURS',publicEaIds:['synthetic-ea','no-proof'],
  sources:[{url:'https://rsssf.org/tables/synthetic.html',sha256:'a'.repeat(64),fetchedAt:'2026-12-31T00:00:00Z',authors:'Synthetic test author',reuse:'COPY_WITH_ACKNOWLEDGEMENT'}],
  clubs:[{eaClubId:'synthetic-ea',providerTeamId:123,name:'Synthetic club',honours:[{competitionKey:'synthetic-league',competitionName:'Synthetic league',category:'DOMESTIC',season:2025,edition:'2025/26',phase:'CHAMPIONSHIP',titleKind:'LEAGUE',source:0,lineHash:'b'.repeat(64)}]}]})}

test('historical honours use exact EA and Real identities, preserve absent records and produce only champions',()=>{
  const archive=fixture(),read=historicalHonoursReader(archive,archive.publicEaIds)
  const records=read('synthetic-ea',123)
  assert.equal(records.length,1);assert.equal(records[0].result,'CHAMPION');assert.equal(records[0].edition,'2025/26')
  assert.deepEqual(read('same-name-but-other-ea',123),[])
  assert.deepEqual(read('synthetic-ea',124),[]);assert.deepEqual(read('synthetic-ea',null),[])
  assert.deepEqual(read('no-proof',123),[])
  assert.equal(deduplicateTrophies([...records,...records]).length,1)
})

test('changed bytes, public scope, attribution and edition evidence fail closed',()=>{
  const a=fixture()
  assert.throws(()=>validateClubHistoricalHonours({...a,digest:'c'.repeat(64)},a.publicEaIds),/ARCHIVE_CHANGED/)
  assert.throws(()=>validateClubHistoricalHonours(a,['synthetic-ea']),/PUBLIC_SCOPE_CHANGED/)
  for(const change of [{sha256:'wrong'},{authors:''},{url:'http://rsssf.org/not-secure'},{url:'https://example.com/unsupported'},{url:'https://rsssf.org/archive?token=not-public'}]){
    const changed=seal({...a,sources:[{...a.sources[0],...change}]})
    assert.throws(()=>validateClubHistoricalHonours(changed,a.publicEaIds),/SOURCE_UNPROVED/)
  }
  for(const change of [{season:2027},{edition:'2026/27'},{edition:'unproved'},{phase:'Runner-up'},{source:9},{lineHash:''}]){
    const changed=seal({...a,clubs:[{...a.clubs[0],honours:[{...a.clubs[0].honours[0],...change}]}]})
    assert.throws(()=>validateClubHistoricalHonours(changed,a.publicEaIds),/EDITION_UNPROVED/)
  }
})

test('duplicate achievements and contradictory winners are not converted into larger totals',()=>{
  const a=fixture(),club=a.clubs[0]
  assert.throws(()=>validateClubHistoricalHonours(seal({...a,clubs:[{...club,honours:[...club.honours,...club.honours]}]}),a.publicEaIds),/DUPLICATE_ACHIEVEMENT/)
  assert.throws(()=>validateClubHistoricalHonours(seal({...a,clubs:[club,{...club,eaClubId:'no-proof',providerTeamId:456}]}),a.publicEaIds),/WINNER_CONFLICT/)
})
