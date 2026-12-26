import type {Prisma} from '../app/generated/prisma/client'
import {catalogueDigest} from '../lib/indexedCatalogueRead'
import {deduplicateTrophies,type TrophyRecord} from '../lib/clubTrophies'
import type {ClubTrophyProjection} from '../lib/clubTrophyPublication'

/** Current, precomputed Real projections only. No Game identity or external requests. */
export async function readClubTrophies(tx:Pick<Prisma.TransactionClient,'$queryRaw'>,clubId:string) {
  const rows=await tx.$queryRaw<{payload:string;payload_digest:string}[]>`
    SELECT p.payload,p.payload_digest FROM futscout_honours.club_projection p
    JOIN futscout_honours.current c ON c.publication_id=p.publication_id
    JOIN public."Club" club ON club.id=p.club_id
    WHERE p.club_id=${clubId} AND club."eaImportVisibility"='PUBLIC'
    ORDER BY c.edition_key`
  const records:TrophyRecord[]=[]
  for(const row of rows){
    if(catalogueDigest(row.payload)!==row.payload_digest)throw Error('TROPHY_PROJECTION_CORRUPTED')
    const projection=JSON.parse(row.payload) as ClubTrophyProjection
    if(projection.version!==1||projection.club.id!==clubId||projection.records.some(r=>r.teamId!==projection.club.providerTeamId))throw Error('TROPHY_PROJECTION_IDENTITY_CHANGED')
    records.push(...projection.records)
  }
  return {records:deduplicateTrophies(records),reviewedEditions:rows.length}
}
