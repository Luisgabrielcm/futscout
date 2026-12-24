import {nacionalFinalIdentity,nacionalFinalLeague} from '../lib/clubDimayorAuthority'
import {competitionSourceIdentityEntity} from '../lib/clubHistoricalCompetition'
import {jamshedpurFinalIdentity,jamshedpurFinalLeague} from '../lib/clubHistoricalCompetition'
import type { PoolClient } from "pg"
import { approvedCompetitionIdentity, type CompetitionIdentity } from "../lib/clubCompetitionIdentity"
import type { CompetitionPlan } from "../lib/clubCompetitionPublication"

/** New Real-only competition identity, never a reassignment of Club.leagueId. */
export async function registerNewRealCompetitionIdentity(db: PoolClient, plan: CompetitionPlan) {
  const binding = approvedCompetitionIdentity(plan.leagueId, plan.providerLeagueId, plan.season)
  const local = (binding as CompetitionIdentity & { newLocalLeague?: { id: string; slug: string; name: string; country: string } } | null)?.newLocalLeague
  if (((binding?.id===jamshedpurFinalIdentity && plan.leagueId===jamshedpurFinalLeague)||(binding?.id===nacionalFinalIdentity&&plan.leagueId===nacionalFinalLeague&&plan.standingsAuthority?.kind==='DIMAYOR_239_2026_FINAL_V1')) && local && plan.finality==='VERIFIED_FINAL_V1') {
    const anchor=(await db.query('SELECT l.country,l."externalId",i."providerEntityId",i.status FROM "League" l JOIN "BrandAssetIdentity" i ON i."entityId"=l.id WHERE l.id=$1 AND i."entityType"=\'LEAGUE\' AND i.provider=\'api-football\' FOR SHARE OF l,i',[competitionSourceIdentityEntity(plan.leagueId)])).rows
    if(anchor.length!==1||anchor[0].country!==plan.leagueCountry||anchor[0].externalId!==null||anchor[0].providerEntityId!==String(plan.providerLeagueId)||anchor[0].status!=='VERIFIED')throw Error('REAL_HISTORICAL_IDENTITY_ANCHOR_CHANGED')
    const existing=(await db.query('SELECT id,slug,name,country,"externalId" FROM "League" WHERE id=$1 FOR SHARE',[local.id])).rows
    if(existing.length){if(Object.entries(local).some(([k,v])=>existing[0][k]!==v)||existing[0].externalId!==null)throw Error('REAL_NEW_COMPETITION_IDENTITY_COLLISION');return}
    await db.query('INSERT INTO "League"(id,slug,name,country,"externalId","createdAt","updatedAt") VALUES($1,$2,$3,$4,NULL,now(),now())',[local.id,local.slug,local.name,local.country])
    return
  }
  if (!binding || !local || local.id !== plan.leagueId || local.id !== `real-competition-api-football-${plan.providerLeagueId}` ||
      local.slug !== `api-football-${plan.providerLeagueId}-real` || local.country !== plan.leagueCountry || !local.name) {
    throw Error("REAL_NEW_COMPETITION_IDENTITY_NOT_APPROVED")
  }
  const league = (await db.query('SELECT id,slug,name,country,"externalId" FROM "League" WHERE id=$1 FOR SHARE', [local.id])).rows[0]
  const identity = (await db.query('SELECT "entityId","providerEntityId",status FROM "BrandAssetIdentity" WHERE "entityType"=\'LEAGUE\' AND provider=\'api-football\' AND ("entityId"=$1 OR "providerEntityId"=$2) FOR SHARE', [local.id, String(plan.providerLeagueId)])).rows
  if (league || identity.length) {
    if (!league || Object.entries(local).some(([key,value]) => league[key] !== value) || league.externalId !== null ||
        identity.length !== 1 || identity[0].entityId !== local.id || identity[0].providerEntityId !== String(plan.providerLeagueId) || identity[0].status !== "VERIFIED") {
      throw Error("REAL_NEW_COMPETITION_IDENTITY_COLLISION")
    }
    return
  }
  await db.query('INSERT INTO "League"(id,slug,name,country,"externalId","createdAt","updatedAt") VALUES($1,$2,$3,$4,NULL,now(),now())', [local.id,local.slug,local.name,local.country])
  await db.query('INSERT INTO "BrandAssetIdentity"(id,"entityType","entityId",provider,"providerEntityId",status,evidence,version,"verifiedAt","createdAt","updatedAt") VALUES($1,\'LEAGUE\',$1,\'api-football\',$2,\'VERIFIED\',$3,1,now(),now(),now())', [local.id,String(plan.providerLeagueId),JSON.stringify({kind:"EXACT_PROVIDER_REAL_COMPETITION_ID",binding:plan.identityBinding,source:binding.evidence,local})])
}
