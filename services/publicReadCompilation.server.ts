import 'server-only'
import type { PoolClient } from 'pg'
import { prisma } from '../lib/prisma'
import { collectPublicReadProjections, currentPublicReadRevision } from './publicReadProjection.server'
import { publicReadHash } from '../lib/publicReadProjection'
import { publicReadRecord,publicReadValue,type PublicReadRecord } from '../lib/publicReadProjection'
import { encodePublicRead } from '../lib/publicReadCodec'
import { getPlayerBySlug, getPlayerSearchOptions, getFeaturedPlayers, getPlayers } from './playerService'
import {getHomeDiscovery} from './homeDiscovery.server'
import {getSearchEntities} from './searchEntities.server'
import { getPlayerRealLifeBySlug } from './playerRealLifeService'
import { getClubs, getClubBySlug, getClubRoster } from './clubService'
import { getGameCareerLeagueCatalog, getLeagueCatalog, getLeagueBySlug } from './leagueService'
import { getCountries } from './countryService'
import { readManualEconomics } from './adminEconomic.server'
import { readResearchEconomics } from './researchEconomicRead.server'
import { readFC27Economics } from './fc27EconomicRead.server'
import { readPlayerRealStatistics } from './realStatisticsRead.server'

import { parsePublicCompilationTasks, publicCompilationRootKinds,preparedCompilation,preparedCompilationRootsValid,type PreparedCompilationRoot, type PublicCompilationTask } from '../lib/publicReadCompilation'
import {pruneExpiredPublicReadProjections} from '../lib/publicReadRetention'
import {preparePublicMembershipChunk,publicMembershipChunks} from './publicMembershipDirectory.server'
import {persistPublicReadBatch} from '../lib/publicReadPersistence'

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
    // The admitted scheduler deduplicates the country directory globally.
    // Prepare both context-specific roots without mixing their membership.
    if(!task.section||task.section==='countries')for(const context of ['GAME','REAL'] as const)await getCountries(context)
    if(!task.section||task.section==='options'){await getPlayerSearchOptions(task.context);await getSearchEntities(task.context,task.locale)}
    if(!task.section||task.section==='featured'){
      await getFeaturedPlayers(task.locale)
      if(task.context==='GAME')await getHomeDiscovery(task.locale)
    }
    if(!task.section||task.section==='clubs')await getClubs({membershipContext:task.context},{careerDirectory:true})
    if(!task.section||task.section==='leagues'){
      if (task.context === 'GAME') await getGameCareerLeagueCatalog({membershipContext:'GAME'},task.locale)
      else await getLeagueCatalog({membershipContext:task.context},task.locale)
    }
    for (const sort of ['overall-desc','potential-desc','value-desc','wage-desc','age-asc','name-asc'] as const)
      if(!task.section||task.section===sort)await getPlayers({membershipContext:task.context,sort},{locale:task.locale,publicSearch:true})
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
  if((await currentPublicReadRevision())?.token!==revision)throw Error('PUBLIC_COMPILE_REVISION_CHANGED')
  const markerInput=publicReadHash(encodePublicRead(tasks[0]))
  const {rows:markers}=await db.query<PublicReadRecord>(`SELECT payload,payload_digest AS digest,
    to_char(valid_until AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "validUntil"
    FROM futscout_read.public_projection WHERE revision=$1 AND kind='compiled:task' AND input_hash=$2 AND valid_until>now()`,[revision,markerInput])
  const prepared=markers[0]?preparedCompilation(publicReadValue<unknown>(markers[0],new Date())?.value,tasks,new Date()):null
  if(prepared){
    const receipts=prepared.roots.map(r=>publicReadHash(JSON.stringify([r.revision,r.kind,r.input,r.digest,r.validUntil]))).sort()
    if(prepared.manifest!==publicReadHash(JSON.stringify([revision,tasks,receipts])))throw Error('PUBLIC_COMPILE_RECEIPT_INTEGRITY')
    const {rows}=await db.query<(PreparedCompilationRoot&{payload:string})>(`SELECT p.revision,p.kind,p.input_hash AS input,p.payload,p.payload_digest AS digest,
      to_char(p.valid_until AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "validUntil"
      FROM futscout_read.public_projection p JOIN jsonb_to_recordset($1::jsonb) AS wanted(revision text,kind text,input text)
      ON p.revision=wanted.revision AND p.kind=wanted.kind AND p.input_hash=wanted.input`,[JSON.stringify(prepared.roots.map(({revision,kind,input})=>({revision,kind,input})))])
    if(preparedCompilationRootsValid(prepared,rows,new Date(),publicReadHash)){
      if((await currentPublicReadRevision())?.token!==revision)throw Error('PUBLIC_COMPILE_REVISION_CHANGED')
      return {revision,tasks:tasks.length,records:prepared.records,skipped:prepared.skipped,manifest:prepared.manifest}
    }
  }
  const compiled = await collectPublicReadProjections(async () => { for (const task of tasks) await execute(task) })
  if (compiled.revision.token !== revision) throw Error('PUBLIC_COMPILE_REVISION_CHANGED')
  const roots = publicCompilationRootKinds(tasks)
  if (compiled.skipped.some(kind=>roots.has(kind))) throw Error('PUBLIC_COMPILE_ROOT_NOT_PREPARED')
  // Oversized optional aggregate readers use the normal bounded fallback. No fabricated truncation.
  const receipts: string[] = []
  await persistPublicReadBatch(db,compiled.records)
  for (const entry of compiled.records) {
    const r = entry.record
    if (roots.has(entry.kind)) receipts.push(publicReadHash(JSON.stringify([entry.revision,entry.kind,entry.input,r.digest,r.validUntil])))
  }
  if ((await currentPublicReadRevision())?.token !== revision) throw Error('PUBLIC_COMPILE_REVISION_CHANGED')
  if (!receipts.length) throw Error('PUBLIC_COMPILE_ROOT_NOT_PREPARED')
  const manifestHash=publicReadHash(JSON.stringify([revision,tasks,receipts.sort()]))
  const rootProofs=compiled.records.filter(entry=>roots.has(entry.kind)).map(entry=>({revision:entry.revision,kind:entry.kind,input:entry.input,digest:entry.record.digest,validUntil:entry.record.validUntil}))
  const deadline=new Date(Math.min(...compiled.records.map(entry=>Date.parse(entry.record.validUntil))))
  for (const task of tasks) {
    const marker=publicReadRecord({schema:1,tasks,manifest:manifestHash,records:compiled.records.length,skipped:compiled.skipped,roots:rootProofs},new Date(),deadline), input=publicReadHash(encodePublicRead(task))
    await db.query(`INSERT INTO futscout_read.public_projection(revision,kind,input_hash,payload,payload_digest,valid_until)
      VALUES($1,'compiled:task',$2,$3,$4,$5) ON CONFLICT DO NOTHING`,[revision,input,marker.payload,marker.digest,marker.validUntil])
  }
  return {revision,tasks:tasks.length,records:compiled.records.length,skipped:compiled.skipped,manifest:manifestHash}
}

