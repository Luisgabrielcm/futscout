import 'server-only'
import type { PoolClient } from 'pg'
import { prisma } from '../lib/prisma'
import { collectPublicReadProjections, currentPublicReadRevision } from './publicReadProjection.server'
import { publicReadHash } from '../lib/publicReadProjection'
import { getPlayerBySlug, getPlayerSearchOptions, getFeaturedPlayers, getPlayers } from './playerService'
import { getPlayerRealLifeBySlug } from './playerRealLifeService'
import { getClubs, getClubBySlug, getClubRoster } from './clubService'
import { getGameCareerLeagueCatalog, getLeagueCatalog, getLeagueBySlug } from './leagueService'
import { getCountries } from './countryService'
import { readManualEconomics } from './adminEconomic.server'
import { readResearchEconomics } from './researchEconomicRead.server'
import { readFC27Economics } from './fc27EconomicRead.server'
import { readPlayerRealStatistics } from './realStatisticsRead.server'

import { parsePublicCompilationTasks, type PublicCompilationTask } from '../lib/publicReadCompilation'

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
  } else if (task.kind === 'club') {
    const club = await getClubBySlug(task.slug,task.context)
    if (club) for (const locale of ['pt','en'] as const) await getClubRoster(club.id,locale,task.context)
  } else if (task.kind === 'league') {
    await getLeagueBySlug(task.slug,task.context)
  } else {
    await getCountries(); await getPlayerSearchOptions(task.context)
    await getFeaturedPlayers(task.locale)
    await getClubs({membershipContext:task.context},{careerDirectory:task.context === 'GAME'})
    if (task.context === 'GAME') await getGameCareerLeagueCatalog({},task.locale)
    else await getLeagueCatalog({membershipContext:task.context})
    for (const sort of ['overall-desc','potential-desc','value-desc','wage-desc','age-asc','name-asc'] as const)
      await getPlayers({membershipContext:task.context,economicContext:task.context,sort},{locale:task.locale})
  }
}

/** Cursor pagination includes all public historical records; no whole-catalog payload. */
export async function publicCompilationPlan(revision: string, cursor: string, group: 'player' | 'club' | 'league') {
  if ((await currentPublicReadRevision())?.token !== revision) throw Error('PUBLIC_COMPILE_REVISION_CHANGED')
  const where = { ...(group === 'league' ? {} : {eaImportVisibility:'PUBLIC' as const}), ...(cursor ? {slug:{gt:cursor}} : {}) }
  const rows = group === 'player' ? await prisma.player.findMany({where,select:{slug:true},orderBy:{slug:'asc'},take:41})
    : group === 'club' ? await prisma.club.findMany({where,select:{slug:true},orderBy:{slug:'asc'},take:41})
    : await prisma.league.findMany({where:cursor ? {slug:{gt:cursor}} : {},select:{slug:true},orderBy:{slug:'asc'},take:41})
  const page = rows.slice(0,40)
  return {revision,group,slugs:page.map(row=>row.slug),next:rows.length>40 ? page.at(-1)!.slug : null}
}

export async function compilePublicReads(db: Pick<PoolClient,'query'>, revision: string, manifest: string) {
  const tasks = parsePublicCompilationTasks(manifest)
  const compiled = await collectPublicReadProjections(async () => { for (const task of tasks) await execute(task) })
  if (compiled.revision.token !== revision) throw Error('PUBLIC_COMPILE_REVISION_CHANGED')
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
    receipts.push(publicReadHash(JSON.stringify([entry.revision,entry.kind,entry.input,r.digest])))
  }
  if ((await currentPublicReadRevision())?.token !== revision) throw Error('PUBLIC_COMPILE_REVISION_CHANGED')
  return {revision,tasks:tasks.length,records:receipts.length,skipped:compiled.skipped,manifest:publicReadHash(JSON.stringify(receipts.sort()))}
}
