import { createHash } from 'node:crypto'
import type { PoolClient } from 'pg'
import type { GatewayCall } from './catalogueGateway'
import { publishClubCompetition, revertClubCompetition } from './clubCompetitionPublication'
import { validateDependentRefresh, type DependentRefresh } from './clubCompetitionAtomicRefresh'
import { validateCompetitionBundle, type CompetitionBundle } from '../lib/clubCompetitionPublication'
import { competitionFresh } from '../lib/clubCompetitionIntegrity'
import {assertInitialRealPublication} from '../lib/clubInitialRealPublication'
import {registerNewRealCompetitionIdentity} from './clubCompetitionIdentityRegistration'

const digest = (value: string) => createHash('sha256').update(value).digest('hex')
const frozenScopeHash = '9799119636e5a6dec97b3c2e74387b79e31dbbe6635c84a0d66079a5fccdc1e3'
type Packet = {
  version: 1
  scope: { clubIds: string[]; groupIds: string[] }
  previousPublication: string | null
  previousRevision: number
  initialRealIdentity?: true
  bundle: CompetitionBundle
  dependents: DependentRefresh[]
}

export async function clubSnapshotGatewayOperation(tx: PoolClient, call: GatewayCall) {
  const { actor, data, op, scope } = call
  const raw = String(data.packet)
  const rollback = op === 'clubSnapshotRollback'
  if (op !== 'clubSnapshotPublish' && !rollback) throw Error('CLUB_SNAPSHOT_OPERATION_INVALID')
  if (digest(raw) !== data.release) throw Error('CLUB_SNAPSHOT_RELEASE_MISMATCH')

  const packet = JSON.parse(raw) as Packet
  const providerLeagueId = packet.bundle?.plan?.providerLeagueId
  if (!Number.isSafeInteger(providerLeagueId) || providerLeagueId < 1) throw Error('CLUB_SNAPSHOT_PACKET_INVALID')
  const {rows:[authorization]} = await tx.query(
    `SELECT a.baseline,a.candidate,j.state FROM futscout_catalog.promotion_attempt p
     JOIN futscout_catalog.promotion_admission a USING(scope,release_hash)
     JOIN futscout_catalog."CatalogueRemoteReleaseJournal" j ON j."releaseHash"=p.release_hash AND j.step=$6
     WHERE p.scope=$1 AND p.release_hash=$2 AND p.owner_id=$3 AND p.holder=$4
       AND p.mode=$5 AND p.state='RUNNING' AND a.active AND a.data_only AND a.baseline=a.candidate FOR UPDATE OF p,a,j`,
    [scope,data.release,data.owner,actor,rollback ? 'rollback' : 'publish',rollback ? 'db-rollback-' + providerLeagueId : 'db-publish'],
  )
  if (authorization?.state !== 'INTENT' || (process.env.VERCEL_DEPLOYMENT_ID && authorization.candidate !== process.env.VERCEL_DEPLOYMENT_ID))
    throw Error('CLUB_SNAPSHOT_DATA_ONLY_INTENT_REQUIRED')

  const { bundle, dependents, previousPublication, previousRevision } = packet
  const initial=packet.initialRealIdentity===true
  if (packet.version !== 1 || digest(JSON.stringify(packet.scope)) !== frozenScopeHash ||
      !Number.isSafeInteger(previousRevision) || !Array.isArray(dependents) ||
      (!initial && (typeof previousPublication!=='string' || !/^cp-[a-f0-9]{64}$/.test(previousPublication) || previousRevision<1))) throw Error('CLUB_SNAPSHOT_PACKET_INVALID')
  validateCompetitionBundle(bundle)
  if(initial) assertInitialRealPublication(bundle.plan,previousPublication,previousRevision,dependents.length)
  const allowed = new Set(packet.scope.clubIds)
  if (!bundle.plan.clubs.length || bundle.plan.clubs.some(club => !allowed.has(club.id)))
    throw Error('CLUB_SNAPSHOT_OUTSIDE_SCOPE')
  const { rows:[currentScope] } = await tx.query(
    'SELECT count(*)::int AS count FROM "Club" WHERE id=ANY($1::text[]) AND "eaImportVisibility"=\'PUBLIC\'',
    [packet.scope.clubIds],
  )
  if (currentScope?.count !== 632) throw Error('CLUB_SNAPSHOT_SCOPE_CHANGED')
  if(!initial) validateDependentRefresh(dependents,previousPublication!,bundle.plan)
  const now = new Date()
  if (!rollback && dependents.some(row => row.next.snapshots.some(s => !competitionFresh(new Date(s.payload.fetchedAt), now))))
    throw Error('CLUB_SNAPSHOT_DEPENDENT_EXPIRED')
  // The same exclusive admission, journal and serializable transaction cover identity and first pointer.
  // This registers only the exact Real namespace; no catalogue Club or Game League is reassigned.
  if(initial && !rollback) {
    const current=await tx.query('SELECT "publicationId",revision FROM "ClubCompetitionCurrent" WHERE "leagueId"=$1 FOR UPDATE',[bundle.plan.leagueId])
    if(current.rowCount) throw Error('CLUB_INITIAL_REAL_PUBLICATION_ALREADY_EXISTS')
    await registerNewRealCompetitionIdentity(tx,bundle.plan)
  }
  const options = initial ? {gatewayTransaction:true,publicScope:packet.scope.clubIds} : { gatewayTransaction: true, dependents,publicScope:packet.scope.clubIds }
  return rollback
    ? revertClubCompetition(tx,bundle.plan.leagueId,'cp-'+bundle.plan.contentHash,previousRevision+1,options)
    : publishClubCompetition(tx,bundle,previousPublication,previousRevision,now,options)
}
