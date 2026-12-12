import type { PrismaClient, Prisma } from '../app/generated/prisma/client'
import { persistEaRatingSnapshots } from './eaRatingSnapshotPersistence'
import type { TrackingPublication, TrackingPublicationStore } from './eaRosterPublication'

type Query = Pick<Prisma.TransactionClient,'$queryRaw'|'$executeRaw'>
async function record(db:Query,id:string):Promise<TrackingPublication|null>{const rows=await db.$queryRaw<{payload:TrackingPublication}[]>`SELECT "payload" FROM "EaRosterTrackingPublication" WHERE "id"=${id}`;return rows[0]?.payload??null}
/** Reuses the project's Prisma client and accepted-rating writer. Never opens a connection. */
export function prismaRosterPublicationStore(db:PrismaClient):TrackingPublicationStore {
 return{
  read:id=>record(db,id),
  readHead:async scope=>{const r=await db.$queryRaw<{id:string;version:number}[]>`SELECT "publicationId" AS id,"version" FROM "EaRosterTrackingHead" WHERE "scopeKey"=${scope}`;return r[0]??null},
  transaction:work=>db.$transaction(async tx=>work({
   head:async scope=>{const r=await tx.$queryRaw<{publicationId:string}[]>`SELECT "publicationId" FROM "EaRosterTrackingHead" WHERE "scopeKey"=${scope}`;return r[0]?.publicationId??null},
   record:id=>record(tx,id),
   persistAcceptedRatings:async(players,source)=>{const ids=await tx.player.findMany({where:{externalId:{in:players.map(p=>p.externalId)}},select:{id:true,externalId:true}});await persistEaRatingSnapshots(tx,players,source,ids.map(p=>({playerId:p.id,externalId:p.externalId!})))},
   assertGameIdentities:async players=>{
    const found=await tx.player.findMany({where:{externalId:{in:players.map(p=>p.eaId)}},select:{id:true,externalId:true,dateOfBirth:true}})
    for(const p of players){const matches=found.filter(r=>r.externalId===p.eaId);if(matches.length!==1||!p.birthDate||matches[0].dateOfBirth?.toISOString().slice(0,10)!==p.birthDate)throw Error('EA_GAME_EXISTING_PERSON_IDENTITY_CONFLICT')}
   },
   insert:async r=>{await tx.$executeRaw`INSERT INTO "EaRosterTrackingPublication" ("id","scopeKey","payload") VALUES (${r.id},${r.scopeKey},${JSON.stringify(r)}::jsonb)`},
   select:async(scope,expected,next,expectedVersion)=>{
    const target=await record(tx,next);if(!target||target.scopeKey!==scope)throw Error('EA_TRACKING_SELECTION_SCOPE_CONFLICT')
    if(expected===null){if(expectedVersion!==0)throw Error('EA_TRACKING_HEAD_CONFLICT');await tx.$executeRaw`INSERT INTO "EaRosterTrackingHead" ("scopeKey","publicationId","version") VALUES (${scope},${next},1)`}
    else if(await tx.$executeRaw`UPDATE "EaRosterTrackingHead" SET "publicationId"=${next},"version"="version"+1 WHERE "scopeKey"=${scope} AND "publicationId"=${expected} AND "version"=${expectedVersion}`!==1)throw Error('EA_TRACKING_HEAD_CONFLICT')
   }
  }),{isolationLevel:'Serializable',timeout:15000,maxWait:3000})
 }
}
