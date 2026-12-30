import 'server-only'
import {prisma} from '../lib/prisma'
import {verifiedClubCountry,type CountryClub,type ClubCountrySource} from '../lib/clubCountryIdentity'
import {Prisma} from '../app/generated/prisma/client'
import {projectPublicRead} from './publicReadProjection.server'
import {gamePublicClubIds} from '../lib/gamePublicClubDirectory'
import {selectedEaCatalog} from '../lib/selectedEaCatalog.server'
import {cache} from 'react'
import {stadiumMapsUrl} from '../lib/stadiumMaps'

/** Narrow persisted evidence only: no provider call, roster write, or dependency on Game league. */
const readClubSources=cache(async(clubId:string)=>{
  return prisma.$queryRaw<ClubCountrySource[]>`
    SELECT p.id AS "publicationId",p.manifest,
      (SELECT jsonb_agg(jsonb_build_object('id',t->'team'->'id','country',t->'team'->'country','national',t->'team'->'national','founded',t->'team'->'founded','stadium',t->'venue'->'name','city',t->'venue'->'city'))
       FROM jsonb_array_elements(p."sourceEvidence"->'teams'->'response') t
       WHERE t->'team'->>'id'=m->>'apiFootballId') AS teams
    FROM "ClubCompetitionCurrent" c JOIN "ClubCompetitionPublication" p ON p.id=c."publicationId"
    CROSS JOIN LATERAL jsonb_array_elements(p.manifest->'clubs') m
    WHERE m->>'id'=${clubId}`
})

export async function getClubCountry(club:CountryClub){
  return verifiedClubCountry(club,await readClubSources(club.id))
}

/** Reuse the authenticated team evidence; never return evidence envelopes to the browser. */
export async function getClubProfileFacts(club:CountryClub){
  const sources=await readClubSources(club.id)
  const country=verifiedClubCountry(club,sources)
  const founded=new Set<number>(),stadiums=new Set<string>()
  const locations=new Map<string,{name:string;city:string;country:string}>()
  for(const source of sources){
    const proof=country.proofs.find(row=>row.publicationId===source.publicationId)
    if(!proof||!country.country||!Array.isArray(source.teams))continue
    for(const team of source.teams as {id:number;founded?:unknown;stadium?:unknown;city?:unknown;country?:unknown}[]){
      if(team.id!==proof.providerTeamId)continue
      if(Number.isInteger(team.founded)&&Number(team.founded)>=1800&&Number(team.founded)<=new Date().getUTCFullYear())founded.add(Number(team.founded))
      if(typeof team.stadium==='string'&&team.stadium.trim()&&team.stadium.length<=160)stadiums.add(team.stadium.trim())
      if(typeof team.stadium==='string'&&typeof team.city==='string'&&typeof team.country==='string'&&team.city.trim()){
        const location={name:team.stadium.trim(),city:team.city.trim(),country:team.country.trim()}
        locations.set(JSON.stringify(location),location)
      }
    }
  }
  const stadium=stadiums.size===1?[...stadiums][0]:null
  const location=locations.size===1?[...locations.values()][0]:null
  return {founded:founded.size===1?[...founded][0]:null,stadium,
    stadiumMapUrl:stadium&&location?.name===stadium?stadiumMapsUrl({...location,verified:true}):null}
}

/** One evidence read for the directory, never one query per card. Country is
 * authenticated against the Real club identity, not inferred from its league. */
export function getPublicClubCountries(){
  return projectPublicRead('clubs:countries', [], readPublicClubCountries)
}

// The filter and its option list share the same request-local evidence batch.
const readPublicClubCountries=cache(async()=>{
    const clubs=await prisma.club.findMany({where:{eaImportVisibility:'PUBLIC',externalId:{in:[...gamePublicClubIds(selectedEaCatalog())]}},select:{id:true,externalId:true,apiFootballId:true,league:{select:{id:true,slug:true,name:true}}}})
    if(!clubs.length)return []
    const rows=await prisma.$queryRaw<(ClubCountrySource & {clubId:string})[]>(Prisma.sql`
      SELECT m->>'id' AS "clubId",p.id AS "publicationId",p.manifest,
        (SELECT jsonb_agg(jsonb_build_object('id',t->'team'->'id','country',t->'team'->'country','national',t->'team'->'national'))
         FROM jsonb_array_elements(p."sourceEvidence"->'teams'->'response') t
         WHERE t->'team'->>'id'=m->>'apiFootballId') AS teams
      FROM (SELECT DISTINCT "publicationId" FROM "ClubCompetitionCurrent") c JOIN "ClubCompetitionPublication" p ON p.id=c."publicationId"
      CROSS JOIN LATERAL jsonb_array_elements(p.manifest->'clubs') m
      WHERE m->>'id' IN (${Prisma.join(clubs.map(club=>club.id))})`)
    const grouped=new Map<string,ClubCountrySource[]>()
    for(const row of rows){const list=grouped.get(row.clubId)??[];list.push(row);grouped.set(row.clubId,list)}
    return clubs.map(club=>({id:club.id,league:club.league,country:verifiedClubCountry(club,grouped.get(club.id)??[]).country}))
})
