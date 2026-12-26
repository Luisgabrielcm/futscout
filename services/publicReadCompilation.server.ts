import 'server-only'
import type { PoolClient } from 'pg'
import { prisma } from '../lib/prisma'
import { collectPublicReadProjections, currentPublicReadRevision } from './publicReadProjection.server'
import { publicReadHash } from '../lib/publicReadProjection'
import { publicReadRecord } from '../lib/publicReadProjection'
import { encodePublicRead } from '../lib/publicReadCodec'
import { getPlayerBySlug, getPlayerSearchOptions, getFeaturedPlayers, getPlayers } from './playerService'
import { getPlayerRealLifeBySlug } from './playerRealLifeService'
import { getClubs, getClubBySlug, getClubRoster } from './clubService'
import { getGameCareerLeagueCatalog, getLeagueCatalog, getLeagueBySlug } from './leagueService'
import { getCountries } from './countryService'
import { readManualEconomics } from './adminEconomic.server'
import { readResearchEconomics } from './researchEconomicRead.server'
import { readFC27Economics } from './fc27EconomicRead.server'
import { readPlayerRealStatistics } from './realStatisticsRead.server'

import { parsePublicCompilationTasks, publicCompilationRootKinds, type PublicCompilationTask } from '../lib/publicReadCompilation'
import {pruneExpiredPublicReadProjections} from '../lib/publicReadRetention'
import {preparePublicMembershipChunk,publicMembershipChunks} from './publicMembershipDirectory.server'

async function execute(task: PublicCompilationTask) {
  if (task.kind === 'player') {
    const game = await getPlayerBySlug(task.slug)
    const real = await getPlayerRealLifeBySlug(task.slug)
    const id = game?.status === 'ready' ? game.player.id : game?.id ?? real?.id
    if (id) {
      await readManualEconomics([id]); await readResearchEconomics([id])
      await readFC27Economics(id,'GAME'); await readFC27Economics(id,'REAL')
      await readPlayerRealStatistics([id])
    }
  } else if(task.kind==='membership'){
    await preparePublicMembershipChunk(task.slug)
  } else if (task.kind === 'club') {
    const club = await getClubBySlug(task.slug,task.context)
    if (club) for (const locale of ['pt','en'] as const) await getClubRoster(club.id,locale,task.context)
  } else if (task.kind === 'league') {
    await getLeagueBySlug(task.slug,task.context)
  } else {
    await getCountries(); await getPlayerSearchOptions(task.context)
    await getFeaturedPlayers(task.locale)
    await getClubs({membershipContext:task.context},{careerDirectory:true})
    if (task.context === 'GAME') await getGameCareerLeagueCatalog({membershipContext:'GAME'},task.locale)
    else await getLeagueCatalog({membershipContext:task.context})
    for (const sort of ['overall-desc','potential-desc','value-desc','wage-desc','age-asc','name-asc'] as const)
      await getPlayers({membershipContext:task.context,sort},{locale:task.locale,publicSearch:true})
  }
}

/** Cursor pagination includes all public historical records; no whole-catalog payload. */
export async function publicCompilationPlan(revision: string, cursor: string, group: 'player' | 'club' | 'league' | 'membership') {
  if ((await currentPublicReadRevision())?.token !== revision) throw Error('PUBLIC_COMPILE_REVISION_CHANGED')
  const where = { ...(group === 'league' ? {} : {eaImportVisibility:'PUBLIC' as const}), ...(cursor ? {slug:{gt:cursor}} : {}) }
  const rows = group==='membership' ? (await publicMembershipChunks()).filter(slug=>!cursor||slug>cursor).slice(0,41).map(slug=>({slug}))
    : group === 'player' ? await prisma.player.findMany({where,select:{slug:true},orderBy:{slug:'asc'},take:41})
    : group === 'club' ? await prisma.club.findMany({where,select:{slug:true},orderBy:{slug:'asc'},take:41})
    : await prisma.league.findMany({where:cursor ? {slug:{gt:cursor}} : {},select:{slug:true},orderBy:{slug:'asc'},take:41})
  const page = rows.slice(0,40)
  const identities = page.map(row=>({slug:row.slug,tasks:group === 'player'||group==='membership' ? [{kind:group,slug:row.slug}]
    : ['GAME','REAL'].map(context=>({kind:group,slug:row.slug,context}))}))
  const keys = identities.flatMap(row=>row.tasks.map(task=>publicReadHash(encodePublicRead(task))))
  const prepared = keys.length ? await prisma.$queryRaw<{input_hash:string}[]>`
    SELECT input_hash FROM futscout_read.public_projection WHERE revision=${revision} AND kind='compiled:task'
      AND input_hash=ANY(${keys}::text[]) AND valid_until>now()` : []
  const done = new Set(prepared.map(row=>row.input_hash))
  return {revision,group,slugs:identities.filter(row=>row.tasks.some(task=>!done.has(publicReadHash(encodePublicRead(task))))).map(row=>row.slug),
    next:rows.length>40 ? page.at(-1)!.slug : null,scanned:page.length}
}

export async function compilePublicReads(db: Pick<PoolClient,'query'>, revision: string, manifest: string) {
  const tasks = parsePublicCompilationTasks(manifest)
  await pruneExpiredPublicReadProjections(db)
  const compiled = await collectPublicReadProjections(async () => { for (const task of tasks) await execute(task) })
  if (compiled.revision.token !== revision) throw Error('PUBLIC_COMPILE_REVISION_CHANGED')
  const roots = publicCompilationRootKinds(tasks)
  if (compiled.skipped.some(kind=>roots.has(kind))) throw Error('PUBLIC_COMPILE_ROOT_NOT_PREPARED')
  // Oversized optional aggregate readers use the normal bounded fallback. No fabricated truncation.
  const receipts: string[] = []
  for (const entry of compiled.records) {
    const r = entry.record
    const inserted = await db.query(`INSERT INTO futscout_read.public_projection(revision,kind,input_hash,payload,payload_digest,valid_until)
      VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING payload_digest`,[entry.revision,entry.kind,entry.input,r.payload,r.digest,r.validUntil])
    if (!inserted.rowCount) {
      const {rows:[existing]} = await db.query('SELECT payload_digest FROM futscout_read.public_projection WHERE revision=$1 AND kind=$2 AND input_hash=$3',[entry.revision,entry.kind,entry.input])
      if (existing?.payload_digest !== r.digest) throw Error('PUBLIC_COMPILE_NONDETERMINISTIC_RESULT')
    }
    if (roots.has(entry.kind)) receipts.push(publicReadHash(JSON.stringify([entry.revision,entry.kind,entry.input,r.digest,r.validUntil])))
  }
  if ((await currentPublicReadRevision())?.token !== revision) throw Error('PUBLIC_COMPILE_REVISION_CHANGED')
  if (!receipts.length) throw Error('PUBLIC_COMPILE_ROOT_NOT_PREPARED')
  const manifestHash=publicReadHash(JSON.stringify([revision,tasks,receipts.sort()]))
  for (const task of tasks) {
    const marker=publicReadRecord({manifest:manifestHash},new Date()), input=publicReadHash(encodePublicRead(task))
    await db.query(`INSERT INTO futscout_read.public_projection(revision,kind,input_hash,payload,payload_digest,valid_until)
      VALUES($1,'compiled:task',$2,$3,$4,$5) ON CONFLICT DO NOTHING`,[revision,input,marker.payload,marker.digest,marker.validUntil])
  }
  return {revision,tasks:tasks.length,records:compiled.records.length,skipped:compiled.skipped,manifest:manifestHash}
}
