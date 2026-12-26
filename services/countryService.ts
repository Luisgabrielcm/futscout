import { projectPublicRead } from './publicReadProjection.server'
import "server-only"
import { cache } from "react"
import { prisma } from "../lib/prisma"
import { concurrentCatalogueReads } from "../lib/concurrentCatalogueReads"
import { nationalityKey } from "../lib/connectedNavigation"
import { getPlayers, type GetPlayersParams } from "./playerService"

// A few hundred grouped values, not the 16k player records. Exact persisted
// variants remain the query scope; never rewrite Player.nationality.
async function readCountries() {
  const groups = await prisma.player.groupBy({ by: ["nationality"], where: { eaImportVisibility: "PUBLIC" }, _count: { _all: true } })
  const countries = new Map<string, { slug: string; name: string; nationalities: string[]; total: number }>()
  for (const group of groups) {
    if (!group.nationality?.trim()) continue
    const slug = nationalityKey(group.nationality)
    if (!slug) continue
    const country = countries.get(slug) ?? { slug, name: group.nationality, nationalities: [], total: 0 }
    country.nationalities.push(group.nationality)
    country.total += group._count._all
    countries.set(slug, country)
  }
  return [...countries.values()].sort((a, b) => a.slug.localeCompare(b.slug))
}

const readConcurrentCountries = concurrentCatalogueReads<"countries", Awaited<ReturnType<typeof readCountries>>>(1)
export const getCountries = cache(() => projectPublicRead('countries:list',[],()=>readConcurrentCountries("countries", readCountries)))

export const getCountry = cache(async (slug: string) => (await getCountries()).find(country => country.slug === slug) ?? null)
export function getCountryPlayers(nationalities: string[], input: GetPlayersParams, locale: "pt" | "en" = "pt") {
  return getPlayers(input, { nationalities, locale })
}
