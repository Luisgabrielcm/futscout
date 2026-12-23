import assert from "node:assert/strict"
import { createHash, randomUUID } from "node:crypto"
import { mkdir, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { clubSourceResponse } from "../lib/clubCompetitionImport"
import { prepareCompetitionPublication } from "../lib/clubCompetitionPublication"
import { competitionFresh } from "../lib/clubCompetitionIntegrity"
import { prepareClubSeason } from "../lib/clubRealSeason"
import { validateDependentRefresh, type DependentRefresh } from "../lib/clubCompetitionDependentValidation"
import { CLUB_COMPETITION_SYNC, clubCompetitionSyncDue } from "../lib/clubCompetitionSync"

type Primary = Parameters<typeof prepareCompetitionPublication>[0]
type FrozenDependent = Pick<DependentRefresh, "previous" | "revision">
type Fixture = { teams?: { home?: { id?: number }; away?: { id?: number } } }

export async function collectClubRenewal(input: {
  key: string
  deployment: string
  scope: { clubIds: string[]; groupIds: string[] }
  previousPublication: string
  previousRevision: number
  previousFetchedAt: string
  observedFixtures: { date: string; status: string }[]
  seasonEnd: string
  league: Pick<Primary, "leagueId" | "leagueCountry" | "providerLeagueId" | "season" | "clubs" | "confirmFinal">
  dependents: FrozenDependent[]
  journalDirectory: string
  maxCalls: number
}, transport: typeof fetch = fetch, clock = () => new Date(), persistence = { mkdir, writeFile }) {
  const hash = (x: string) => createHash("sha256").update(x).digest("hex")
  assert.match(input.deployment, /^dpl_[A-Za-z0-9]+$/)
  assert.match(input.previousPublication, /^cp-[a-f0-9]{64}$/)
  assert(Number.isSafeInteger(input.previousRevision) && input.previousRevision > 0)
  const previousFetchedAt = new Date(input.previousFetchedAt)
  assert(Number.isFinite(previousFetchedAt.getTime()))
  const due = clubCompetitionSyncDue({ fetchedAt: previousFetchedAt, fixtures: input.observedFixtures,
    seasonEnd: input.seasonEnd, verifiedFinal: input.league.confirmFinal === true, now: clock() })
  if (!due.due) return { status: "NOT_DUE", reason: due.reason } as const
  assert(input.key)
  const extras = new Map<string, { id: number; season: number; table: boolean }>()
  for (const { previous } of input.dependents) {
    assert.equal(previous.primaryPublicationId, input.previousPublication)
    for (const snapshot of previous.snapshots) {
      const key = snapshot.providerLeagueId + ':' + snapshot.season; extras.set(key, { id: snapshot.providerLeagueId, season: snapshot.season, table: snapshot.payload.standings !== null || extras.get(key)?.table === true })
    }
  }
  assert(Number.isSafeInteger(input.maxCalls) && input.maxCalls <= CLUB_COMPETITION_SYNC.maxDailyCallsPerLeague &&
    input.maxCalls >= CLUB_COMPETITION_SYNC.providerCallsPerRun + extras.size + [...extras.values()].filter(x=>x.table).length, "CLUB_SOURCE_BUDGET")
  const journal = join(input.journalDirectory, hash(JSON.stringify([input.deployment,input.previousPublication,input.previousRevision])))
  await persistence.mkdir(input.journalDirectory, { recursive: true })
  await persistence.mkdir(journal)

  const collect = async (resource: string, id: number, season: number) => {
    const tag = join(journal, [id, season, resource].join("-"))
    await persistence.writeFile(tag + ".intent.json", JSON.stringify({ id, season, resource, at: clock().toISOString() }), { flag: "wx", flush: true })
    const url = new URL("/" + resource, "https://v3.football.api-sports.io")
    url.searchParams.set(resource === "leagues" ? "id" : "league", String(id))
    url.searchParams.set("season", String(season))
    if (resource === "fixtures") url.searchParams.set("timezone", "UTC")
    const response = await transport(url, { method: "GET", redirect: "error", signal: AbortSignal.timeout(15_000),
      headers: { "x-apisports-key": input.key } })
    if (response.status === 429) throw Error("API_FOOTBALL_RATE_LIMIT")
    assert.equal(response.status, 200, "CLUB_SOURCE_HTTP")
    const raw = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await response.arrayBuffer())
    assert(!raw.includes(input.key), "CLUB_SOURCE_SECRET_IN_BODY")
    const payload: unknown = JSON.parse(raw)
    const rows = clubSourceResponse(payload)
    const fetchedAt = clock().toISOString()
    const sha256 = hash(raw)
    await persistence.writeFile(tag + ".json", raw, { flag: "wx", flush: true })
    await persistence.writeFile(tag + ".receipt.json", JSON.stringify({ sha256, fetchedAt, count: rows.length }), { flag: "wx", flush: true })
    return { payload, rows, fetchedAt, sha256 }
  }
  const { providerLeagueId: id, season } = input.league
  const league = await collect("leagues", id, season)
  const teams = await collect("teams", id, season)
  const standings = await collect("standings", id, season)
  const fixtures = await collect("fixtures", id, season)
  const bundle = prepareCompetitionPublication({ ...input.league, fetchedAt: new Date(league.fetchedAt), league: league.payload,
    teams: teams.payload, standings: standings.payload, fixtures: fixtures.payload })
  assert(bundle.plan.clubs.every(club => input.scope.clubIds.includes(club.id)), "CLUB_OUTSIDE_SCOPE")
  const collected = new Map<string, Awaited<ReturnType<typeof collect>>>()
  for (const [key, extra] of extras) {
    collected.set(key, await collect("fixtures", extra.id, extra.season))
  }
  const tables = new Map<string, Awaited<ReturnType<typeof collect>>>(); for (const [key, extra] of extras) if(extra.table) tables.set(key,await collect('standings',extra.id,extra.season))
  const primary = "cp-" + bundle.plan.contentHash
  const dependents = input.dependents.map(({ previous, revision }) => {
    const observations = previous.snapshots.map(snapshot => {
      const source = collected.get(snapshot.providerLeagueId + ":" + snapshot.season)!
      const fixtures = source.rows.filter(raw => {
        const teams = (raw as Fixture | null)?.teams
        return teams?.home?.id === previous.club.apiFootballId || teams?.away?.id === previous.club.apiFootballId
      })
      const table=tables.get(snapshot.providerLeagueId+':'+snapshot.season); const data=table?.rows[0] as {league?:{standings?:{team?:{id?:number}}[][]}}|undefined; const applicable=data?.league?.standings?.flat().some(row=>row.team?.id===previous.club.apiFootballId);
      return { ...(applicable?{standings:data,standingsFetchedAt:table!.fetchedAt}:{}),providerLeagueId: snapshot.providerLeagueId, season: snapshot.season, metadata: snapshot.payload.metadata,
        fixtures, fetchedAt: source.fetchedAt, sourceHash: source.sha256 }
    })
    const { plan: next, pending } = prepareClubSeason({ club: previous.club, season: previous.season,
      primaryPublicationId: primary, observations, previous: previous.snapshots })
    assert.equal(pending.length, 0, "CLUB_DEPENDENT_EVIDENCE_PENDING")
    assert(next.snapshots.every(snapshot => competitionFresh(new Date(snapshot.payload.fetchedAt), clock()) &&
      Date.parse(snapshot.payload.fetchedAt) > Date.parse(previous.snapshots.find(prior => prior.providerLeagueId === snapshot.providerLeagueId)!.payload.fetchedAt)),
    "CLUB_DEPENDENT_NOT_RENEWED")
    return { previous, next, revision }
  })
  validateDependentRefresh(dependents, input.previousPublication, bundle.plan)
  const packet = JSON.stringify({ version: 1, scope: input.scope, previousPublication: input.previousPublication,
    previousRevision: input.previousRevision, bundle, dependents })
  const approval = { release: hash(packet), baseline: input.deployment, candidate: input.deployment }
  const envelope = { packet, approval, mode: "publish", owner: randomUUID(), nonce: randomUUID() }
  await persistence.writeFile(join(journal, "package.json"), JSON.stringify(envelope), { flag: "wx", flush: true })
  return { status: "PREPARED", journal, envelope } as const
}
