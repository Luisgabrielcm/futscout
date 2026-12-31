import {verifiedClubCountry,type CountryClub,type ClubCountrySource} from './clubCountryIdentity'
import {stadiumMapsUrl} from './stadiumMaps'

/** One identity validator for profile presentation and the complete coverage census.
 * A league/country/name match alone cannot admit a historical fact. */
export function clubProfileFactsFromEvidence(club:CountryClub,sources:readonly ClubCountrySource[],year=new Date().getUTCFullYear()){
  const country=verifiedClubCountry(club,sources)
  const founded=new Set<number>(),stadiums=new Set<string>(),names=new Set<string>()
  const locations=new Map<string,{name:string;city:string;country:string}>()
  for(const source of sources){
    const proof=country.proofs.find(row=>row.publicationId===source.publicationId)
    if(!proof||!country.country||!Array.isArray(source.teams))continue
    for(const team of source.teams as {id:number;name?:unknown;founded?:unknown;stadium?:unknown;city?:unknown;country?:unknown}[]){
      if(team.id!==proof.providerTeamId)continue
      if(typeof team.name==='string'&&team.name.trim()&&team.name.length<=160)names.add(team.name.trim())
      if(Number.isInteger(team.founded)&&Number(team.founded)>=1800&&Number(team.founded)<=year)founded.add(Number(team.founded))
      if(typeof team.stadium==='string'&&team.stadium.trim()&&team.stadium.length<=160)stadiums.add(team.stadium.trim())
      if(typeof team.stadium==='string'&&typeof team.city==='string'&&typeof team.country==='string'&&team.city.trim()){
        const location={name:team.stadium.trim(),city:team.city.trim(),country:team.country.trim()}
        locations.set(JSON.stringify(location),location)
      }
    }
  }
  const stadium=stadiums.size===1?[...stadiums][0]:null
  const location=locations.size===1?[...locations.values()][0]:null
  return {founded:founded.size===1?[...founded][0]:null,stadium,...(names.size===1?{realName:[...names][0]}:{}),
    stadiumMapUrl:stadium&&location?.name===stadium?stadiumMapsUrl({...location,verified:true}):null}
}
