import assert from 'node:assert/strict'
import {test} from 'node:test'
import current from '../../../lib/data/clubCompetitionIdentities.json'
import historical from '../../../lib/data/clubHistoricalCompetitionIdentities.json'
import admissions from '../../../lib/data/clubRealTeamIdentities.json'
import {competitionHash} from '../../../lib/clubCompetitionIntegrity'
import {verifiedClubCountry,type CountryClub,type ClubCountrySource} from '../../../lib/clubCountryIdentity'
import {CLUB_TABS,resolveClubTab,clubText} from '../../../lib/i18n/clubExperience'
import {getCountryFlag} from '../../../lib/countryFlags'
import {displayNationality} from '../../../lib/i18n/countries'

const bindings=[...current,...historical]
function fixture(provider:number,team?:number){
 const binding=bindings.find(b=>b.providerLeagueId===provider&&b.members.some(m=>team===undefined||m.providerTeamId===team))!
 assert(binding)
 const member=binding.members.find(m=>team===undefined||m.providerTeamId===team)!
 const participant=('sourceParticipants' in binding?binding.sourceParticipants?.find(p=>p.providerTeamId===member.providerTeamId):null)??{country:binding.country.name,national:false}
 const plan={version:1,season:binding.season,identityBinding:{id:binding.id,hash:competitionHash(binding)},clubs:[{id:member.clubId,eaClubId:member.eaClubId,apiFootballId:member.providerTeamId}]}
 const contentHash=competitionHash(plan)
 const source:ClubCountrySource={publicationId:'cp-'+contentHash,manifest:{...plan,contentHash},teams:[{id:member.providerTeamId,country:participant.country,national:participant.national}]}
 const club:CountryClub={id:member.clubId,externalId:member.eaClubId,apiFootballId:member.providerTeamId}
 return {club,source,country:participant.country}
}
test('country comes from the exact verified team, independently of the Game league',()=>{
 const f=fixture(79),result=verifiedClubCountry({...f.club,leagueId:'rest-of-world'} as CountryClub,[f.source])
 assert.equal(result.country,f.country);assert.equal(getCountryFlag(result.country)?.code,'DE')
 assert.equal(displayNationality(result.country,'pt'),'Alemanha');assert.equal(displayNationality(result.country,'en'),'Germany')
})
test('cross-border clubs retain their team country, not the competition country',()=>{
 const f=fixture(253,1603)
 assert.equal(f.country,'Canada');assert.equal(verifiedClubCountry(f.club,[f.source]).country,'Canada')
})
test('missing, changed and duplicate identity evidence fails closed',()=>{
 const {club,source}=fixture(79)
 assert.equal(verifiedClubCountry(club,[]).country,null)
 assert.equal(verifiedClubCountry({...club,externalId:'different'},[source]).reason,'REAL_IDENTITY_CHANGED')
 assert.equal(verifiedClubCountry({...club,apiFootballId:999999},[source]).reason,'PROVIDER_IDENTITY_CHANGED')
 assert.equal(verifiedClubCountry(club,[{...source,teams:[...(source.teams as unknown[]),...(source.teams as unknown[])]}]).country,null)
 assert.equal(verifiedClubCountry(club,[{...source,teams:[{id:club.apiFootballId,country:'France',national:false}]}]).reason,'TEAM_COUNTRY_CONTEXT_CHANGED')
 assert.equal(verifiedClubCountry(club,[{...source,teams:[{id:club.apiFootballId,country:'Germany',national:true}]}]).country,null)
 assert.equal(verifiedClubCountry(club,[{...source,publicationId:'cp-'+'a'.repeat(64)}]).country,null)
})
test('explicit versioned Real corrections are accepted without changing the catalogue ID',()=>{
 const admission=admissions[0]
 const f=fixture(admission.providerLeagueId,admission.providerTeamId)
 assert(admission)
 const corrected={...f.club,apiFootballId:admission.expectedCatalogApiFootballId}
 assert.equal(verifiedClubCountry(corrected,[f.source]).country,f.country)
 assert.equal(corrected.apiFootballId,admission.expectedCatalogApiFootballId)
})
test('statistics URLs fall back to overview and neither language includes a statistics tab',()=>{
 for(const value of ['statistics',['statistics'],undefined,'unknown'])assert.equal(resolveClubTab(value),'overview')
 for(const tab of CLUB_TABS)assert.equal(resolveClubTab(tab),tab)
 for(const locale of ['pt','en'] as const){const names=CLUB_TABS.map(t=>clubText(locale,t));assert(!names.includes('Estatísticas' as never));assert(!names.includes('Statistics' as never))}
 assert(CLUB_TABS.includes('trophies'));assert(CLUB_TABS.includes('standings'));assert(CLUB_TABS.includes('fixtures'))
})

test('country labels use only registered aliases or the verified country-code pair',()=>{
 const korea=fixture(292),usa=fixture(253,1602)
 assert.equal(getCountryFlag(verifiedClubCountry(korea.club,[korea.source]).country)?.code,'KR')
 assert.equal(getCountryFlag(verifiedClubCountry(usa.club,[usa.source]).country)?.code,'US')
})
