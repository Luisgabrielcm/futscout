import admissions from './data/clubRealTeamIdentities.json'
import {competitionHash} from './clubCompetitionIntegrity'
import {competitionIdentityByRef} from './clubCompetitionIdentity'
import {getCountryFlag} from './countryFlags'

export type CountryClub={id:string;externalId:string|null;apiFootballId:number|null}
export type ClubCountrySource={publicationId:string;manifest:unknown;teams:unknown}
export type ClubCountryResult={country:string|null;reason:string;proofs:{publicationId:string;identityId:string;providerTeamId:number}[]}
type Manifest={version:number;contentHash:string;season:number;identityBinding?:{id:string;hash:string};clubs:{id:string;eaClubId?:string|null;apiFootballId:number}[]}

/** Country belongs to the authenticated Real team, never to the current Game league or a name match. */
export function verifiedClubCountry(club:CountryClub,sources:readonly ClubCountrySource[]):ClubCountryResult{
  const proofs:ClubCountryResult['proofs']=[],countries=new Map<string,string>()
  if(!club.externalId)return {country:null,reason:'EA_IDENTITY_ABSENT',proofs}
  for(const source of sources){
    const plan=source.manifest as Manifest
    if(!plan?.identityBinding)continue
    try{
      const {contentHash,...body}=plan
      if(plan.version!==1||source.publicationId!=='cp-'+contentHash||competitionHash(body)!==contentHash)return {country:null,reason:'PUBLICATION_INTEGRITY_CHANGED',proofs:[]}
      const identity=competitionIdentityByRef(plan.identityBinding)
      if(!identity)continue
      const members=plan.clubs.filter(m=>m.id===club.id),bindings=identity.members.filter(m=>m.clubId===club.id)
      if(members.length!==1||bindings.length!==1)return {country:null,reason:'REAL_IDENTITY_AMBIGUOUS',proofs:[]}
      const member=members[0],binding=bindings[0]
      if(binding.eaClubId!==club.externalId||member.eaClubId!==club.externalId||member.apiFootballId!==binding.providerTeamId)return {country:null,reason:'REAL_IDENTITY_CHANGED',proofs:[]}
      const admitted=admissions.some(row=>row.clubId===club.id&&row.eaClubId===club.externalId&&row.season===plan.season&&row.expectedCatalogApiFootballId===club.apiFootballId&&row.providerTeamId===member.apiFootballId)
      if(club.apiFootballId!==member.apiFootballId&&!admitted)return {country:null,reason:'PROVIDER_IDENTITY_CHANGED',proofs:[]}
      const teams=source.teams as {id?:unknown;country?:unknown;national?:unknown}[]|null
      if(!Array.isArray(teams)||teams.length!==1)return {country:null,reason:'TEAM_COUNTRY_EVIDENCE_AMBIGUOUS',proofs:[]}
      const team=teams[0]
      if(team.id!==member.apiFootballId||team.national!==false||typeof team.country!=='string'||!team.country.trim())return {country:null,reason:'TEAM_COUNTRY_UNPROVED',proofs:[]}
      const participants=identity.sourceParticipants?.filter(p=>p.providerTeamId===member.apiFootballId)
      const expected=participants?.length===1?participants[0]:!identity.sourceParticipants?{country:identity.country.name,national:false}:null
      if(!expected||expected.national!==false||expected.country!==team.country)return {country:null,reason:'TEAM_COUNTRY_CONTEXT_CHANGED',proofs:[]}
      const direct=getCountryFlag(team.country),label=getCountryFlag(team.country.replaceAll('-',' '))
      const sameCountry=team.country===identity.country.name?getCountryFlag(identity.country.code):null
      const flag=direct??label??sameCountry
      const country=direct?team.country.trim():flag?.code??team.country.trim()
      const code=flag?.code??country.toLowerCase()
      countries.set(code,country);proofs.push({publicationId:source.publicationId,identityId:identity.id,providerTeamId:member.apiFootballId})
    }catch{return {country:null,reason:'IDENTITY_PROOF_UNVERIFIED',proofs:[]}}
  }
  return countries.size===1?{country:[...countries.values()][0],reason:'VERIFIED_REAL_TEAM_COUNTRY',proofs}:{country:null,reason:countries.size?'COUNTRY_CONFLICT':'COUNTRY_EVIDENCE_ABSENT',proofs:[]}
}
