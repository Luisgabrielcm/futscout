import { approvedCompetitionIdentity } from "../lib/clubCompetitionIdentity"
import { prepareCompetitionPublication } from "../lib/clubCompetitionPublication"
import "./operationalEnv"
import { PrismaClient } from "../app/generated/prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"
import { clubSourceResponse } from "../lib/clubCompetitionImport"

const origin = "https://v3.football.api-sports.io"

export function parseAuditArgs(args: string[]) {
  if (args.length !== 4 || args[0] !== "--league" || args[2] !== "--season" ||
      !/^[a-z0-9-]+$/.test(args[1] ?? "") || !/^20\d{2}$/.test(args[3] ?? ""))
    throw new Error("Usage: --league <slug> --season <source-year>; read-only audit")
  return { slug: args[1], season: Number(args[3]) }
}

export async function fetchClubCompetitionSource(key: string, providerLeagueId: number, season: number, transport: typeof fetch = fetch) {
  if (!key || !Number.isSafeInteger(providerLeagueId) || providerLeagueId <= 0 ||
      !Number.isSafeInteger(season) || season < 2000 || season > 2100) throw new Error("INVALID_SOURCE_CONFIG")
  const request = async (route: string, params: Record<string, string>) => {
    const url = new URL(route, origin)
    for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value)
    const response = await transport(url.toString(), { method: "GET", redirect: "error", signal: AbortSignal.timeout(15000),
      headers: { "x-apisports-key": key } })
    if (response.status === 429) throw new Error("API_FOOTBALL_RATE_LIMIT")
    if (response.status !== 200) throw new Error(`API_FOOTBALL_HTTP_${response.status}`)
    const payload: unknown = await response.json()
    clubSourceResponse(payload)
    return payload
  }
  const filters = { league: String(providerLeagueId), season: String(season) }
  // Four calls maximum. Fail-stop: never retry or continue after 429.
  return {
    league: await request("/leagues", { id: String(providerLeagueId), season: String(season) }),
    teams: await request("/teams", filters),
    standings: await request("/standings", filters),
    fixtures: await request("/fixtures", { ...filters, timezone: "UTC" }),
  }
}

async function main() {
  const { slug, season } = parseAuditArgs(process.argv.slice(2))
  if (!process.env.DATABASE_URL || !process.env.API_FOOTBALL_KEY) throw new Error("DATABASE_URL and API_FOOTBALL_KEY are required")
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })
  try {
    const local = await db.$transaction(async tx => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`
      const league = await tx.league.findUnique({ where: { slug }, select: { id: true, slug: true, country: true,
        clubs: { where: { eaImportVisibility: "PUBLIC" }, select: { id: true, slug: true, externalId: true, leagueId: true, apiFootballId: true } } } })
      if (!league) throw new Error("LEAGUE_NOT_FOUND")
      const identities = await tx.brandAssetIdentity.findMany({ where: { entityType: "LEAGUE", entityId: league.id,
        provider: "api-football", status: "VERIFIED" }, select: { providerEntityId: true } })
      if (identities.length !== 1 || !/^[1-9]\d*$/.test(identities[0].providerEntityId)) throw new Error("LEAGUE_PROVIDER_ID_UNVERIFIED")
      const providerLeagueId = Number(identities[0].providerEntityId)
      const binding = approvedCompetitionIdentity(league.id,providerLeagueId,season)
      const clubs = binding ? await tx.club.findMany({where:{id:{in:binding.members.map(row=>row.clubId)},eaImportVisibility:"PUBLIC"},select:{id:true,slug:true,externalId:true,leagueId:true,apiFootballId:true}}) : league.clubs
      return { ...league, clubs, providerLeagueId }
    }, { isolationLevel: "RepeatableRead", maxWait: 5000, timeout: 30000 })
    const source = await fetchClubCompetitionSource(process.env.API_FOOTBALL_KEY, local.providerLeagueId, season)
    const prepared = prepareCompetitionPublication({leagueId:local.id,leagueCountry:local.country,providerLeagueId:local.providerLeagueId,season,fetchedAt:new Date(),...source,clubs:local.clubs})
    console.log(JSON.stringify({ kind: "club-competition-source-audit", leagueId: local.id, slug, season,
      providerLeagueId: local.providerLeagueId, teamCount: prepared.plan.clubs.length, eligibleCount: prepared.plan.clubs.length,
      excludedCount: 0, identityBinding:prepared.plan.identityBinding, standingsHash: prepared.plan.standingsHash,
      fixtureCounts: prepared.fixtures.map(row => ({ clubId: row.clubId, slug: row.slug, count: row.payload.length, hash: row.fixtureHash })) }))
  } finally { await db.$disconnect() }
}

if (process.argv[1]?.endsWith("auditClubCompetitionSource.ts")) {
  main().catch(error => { console.error(error instanceof Error ? error.message : "Source audit failed"); process.exitCode = 1 })
}
