import 'server-only'
import { cache } from 'react'
import { projectPublicRead, publicRootProofScope } from './publicReadProjection.server'
import { prisma } from '../lib/prisma'
import { concurrentCatalogueReads } from '../lib/concurrentCatalogueReads'
import { nationalityKey, type PlayerNationalityContext } from '../lib/connectedNavigation'
import { nationalityMemberships, type NationalityMember } from '../lib/nationalityMembership'
import { potentialPageSql } from '../lib/futscoutPotential/catalog'
import { withPrismaReadOnly } from '../lib/prismaReadOnly'
import { readNationalityEvidence, provenAdditionalNationalities } from './nationalityEvidence.server'
import { getPlayers, type GetPlayersParams } from './playerService'
import { selectedEaPlayer } from '../lib/selectedEaCatalog.server'
import { nativeCongoFlag } from '../lib/nativeNationalityFlag'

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
      // Reuse the existing person-bound correction for the ambiguous native
      // Congo label. Never reinterpret the Real label or a represented team.
      for (const row of primary) if (row.nationality === 'Congo' && selectedEaPlayer(row) &&
          nativeCongoFlag(row.externalId ?? undefined, row.dateOfBirth?.toISOString().slice(0, 10))) row.nationality = 'CG'
    }
    const evidence = readNationalityEvidence().filter(row => row.context === context)
    const identities = evidence.length ? await tx.player.findMany({ where: { id: { in: [...new Set(evidence.map(row => row.playerId))] } },
      select: { id: true, externalId: true, dateOfBirth: true } }) : []
    return nationalityMemberships(primary, provenAdditionalNationalities(evidence, identities, context))
  })
}
const concurrent = concurrentCatalogueReads<PlayerNationalityContext, Awaited<ReturnType<typeof readMemberships>>>(2)
export const getNationalityMemberships = cache((context: PlayerNationalityContext = 'GAME') => concurrent(context, () => readMemberships(context)))

// Send only country summaries to the browser, never the player inventory.
export const getCountries = cache((context: PlayerNationalityContext = 'GAME') => projectPublicRead('countries:list:v2', [context], async () =>
  (await getNationalityMemberships(context)).map(country => ({ slug: country.slug, name: country.name, nationalities: country.nationalities, total: country.total }))))
export const getCountry = cache(async (slug: string, context: PlayerNationalityContext = 'GAME') =>
  (await getCountries(context)).find(country => country.slug === slug) ?? null)

export async function getCountryPlayers(nationalities: string[], input: GetPlayersParams, locale: 'pt' | 'en' = 'pt') {
  const context = input.membershipContext === 'REAL' ? 'REAL' : 'GAME'
  const keys = new Set(nationalities.map(nationalityKey).filter(Boolean))
  const ids = [...new Set((await getNationalityMemberships(context)).filter(country => keys.has(country.slug)).flatMap(country => country.playerIds))]
  // Identity union precedes every search/filter/count/order/page in getPlayers.
  return getPlayers({ ...input, membershipContext: context, economicContext: context }, { playerIds: ids, publicSearch: true, locale })
}
