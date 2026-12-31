import 'server-only'
import { createHash } from 'node:crypto'
import { cache } from 'react'
import { projectPublicRead, publicRootProofScope } from './publicReadProjection.server'
import { prisma } from '../lib/prisma'
import { concurrentCatalogueReads } from '../lib/concurrentCatalogueReads'
import { nationalityKey, type PlayerNationalityContext } from '../lib/connectedNavigation'
import { nationalityMemberships, gameNationalityLabel, nationalityCountryProjectionKind, type NationalityMember } from '../lib/nationalityMembership'
import { potentialPageSql } from '../lib/futscoutPotential/catalog'
import { withPrismaReadOnly } from '../lib/prismaReadOnly'
import { readNationalityEvidence, provenAdditionalNationalities } from './nationalityEvidence.server'
import { getPlayers, type GetPlayersParams } from './playerService'
import { selectedEaPlayer, selectedEaCatalog } from '../lib/selectedEaCatalog.server'

async function readMemberships(context: PlayerNationalityContext) {
  const params = { membershipContext: context, economicContext: context, sort: 'name-asc' as const }
  // Real catalogue eligibility includes a published Real membership (or the
  // existing approved-current-club branch), not merely a visible Player row.
  const realFilter = context === 'REAL' ? await (async () => {
    const filters = await import('../lib/jointTransferCatalog')
    if (publicRootProofScope()) return filters.jointDirectoryCatalogFilter(
      [...(await (await import('./publicMembershipDirectory.server')).readPublicMembershipDirectory()).values()], params, { publicSearch: true }).sql
    return filters.jointCatalogFilter([...(await (await import('./clubMembershipCatalog.server')).readDirectoryJointSelections()).values()]
      .filter(row => row.views.real).map(row => row.payload), params, { publicSearch: true }).sql
  })() : undefined
  return withPrismaReadOnly(prisma, async tx => {
    const primary = await tx.$queryRaw<(NationalityMember & { externalId: string | null; dateOfBirth: Date | null })[]>(potentialPageSql(params,
      { publicSearch: true }, undefined, realFilter, undefined, 'nationalities'))
    if (context === 'GAME') {
      for (const row of primary) {
        const selected = selectedEaPlayer(row)
        if (selected) row.nationality = gameNationalityLabel(row.nationality, selected.gameNationalityEaId, selectedEaCatalog()?.edition) ?? null
      }
    }
    const evidence = readNationalityEvidence().filter(row => row.context === context || row.context === 'PERSONAL')
    const identities = evidence.length ? await tx.player.findMany({ where: { id: { in: [...new Set(evidence.map(row => row.playerId))] } },
      select: { id: true, externalId: true, dateOfBirth: true } }) : []
    return nationalityMemberships(primary, provenAdditionalNationalities(evidence, identities, context))
  })
}
const concurrent = concurrentCatalogueReads<PlayerNationalityContext, Awaited<ReturnType<typeof readMemberships>>>(2)
export const getNationalityMemberships = cache((context: PlayerNationalityContext = 'GAME') => concurrent(context, () => readMemberships(context)))

// Send only country summaries to the browser, never the player inventory.
export const getCountries = cache((context: PlayerNationalityContext = 'GAME') => {
  // File evidence does not emit a database source event. Bind its validated
  // content to the projection key so deployment changes cannot reuse old counts.
  const evidence = readNationalityEvidence()
  const args = evidence.length ? [context, createHash('sha256').update(JSON.stringify(evidence)).digest('hex')] : [context]
  return projectPublicRead(nationalityCountryProjectionKind, args, async () =>
    (await getNationalityMemberships(context)).map(country => ({ slug: country.slug, name: country.name, nationalities: country.nationalities, total: country.total })))
})
export const getCountry = cache(async (slug: string, context: PlayerNationalityContext = 'GAME') =>
  (await getCountries(context)).find(country => country.slug === slug) ?? null)

export async function getCountryPlayers(nationalities: string[], input: GetPlayersParams, locale: 'pt' | 'en' = 'pt') {
  const context = input.membershipContext === 'REAL' ? 'REAL' : 'GAME'
  const keys = new Set(nationalities.map(nationalityKey).filter(Boolean))
  const ids = [...new Set((await getNationalityMemberships(context)).filter(country => keys.has(country.slug)).flatMap(country => country.playerIds))]
  // Identity union precedes every search/filter/count/order/page in getPlayers.
  return getPlayers({ ...input, membershipContext: context, economicContext: context }, { playerIds: ids, publicSearch: true, locale })
}
