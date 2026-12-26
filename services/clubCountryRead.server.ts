import 'server-only'
import {prisma} from '../lib/prisma'
import {verifiedClubCountry,type CountryClub,type ClubCountrySource} from '../lib/clubCountryIdentity'

/** Narrow persisted evidence only: no provider call, roster write, or dependency on Game league. */
export async function getClubCountry(club:CountryClub){
  const sources=await prisma.$queryRaw<ClubCountrySource[]>`
    SELECT p.id AS "publicationId",p.manifest,
      (SELECT jsonb_agg(jsonb_build_object('id',t->'team'->'id','country',t->'team'->'country','national',t->'team'->'national'))
       FROM jsonb_array_elements(p."sourceEvidence"->'teams'->'response') t
       WHERE t->'team'->>'id'=m->>'apiFootballId') AS teams
    FROM "ClubCompetitionCurrent" c JOIN "ClubCompetitionPublication" p ON p.id=c."publicationId"
    CROSS JOIN LATERAL jsonb_array_elements(p.manifest->'clubs') m
    WHERE m->>'id'=${club.id}`
  return verifiedClubCountry(club,sources)
}
