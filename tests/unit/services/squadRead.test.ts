import assert from "node:assert/strict"
import { test } from "node:test"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import type { SelectedPlayer } from "../../../types/playerSelection"
import type { readSquadMembers } from "../../../services/squadRead.server"
import * as planning from "../../../lib/squadPlanning"
import * as builder from "../../../lib/squadBuilder"
import * as selections from "../../../lib/playerSelections"

test("complete squads use bounded central readers with at most two concurrent batches and a lean ordered DTO", async () => {
  let running = 0, peak = 0
  const calls: { count: number; context: string }[] = []
  const { readSquadMembers: read } = loadCatalogModule<{ readSquadMembers: typeof readSquadMembers }>("services/squadRead.server.ts", {
    "server-only": {}, "../lib/squadPlanning": planning, "../lib/squadBuilder": builder, "../lib/playerSelections": selections,
    "../lib/publicEconomicOverlay": { confirmedEconomicFreeAgent: () => false, zeroGameSalary: () => false },
    "../lib/wagePublication": { wagePresentation: () => null },
    "./playerSelectionService": { getContextualSelectedPlayers: async (slugs: string[], limit: number, locale: string, context: string) => {
      assert.equal(limit, 24); assert.equal(locale, "pt")
      calls.push({ count: slugs.length, context }); running++; peak = Math.max(peak, running)
      await new Promise(resolve => setTimeout(resolve, 2)); running--
      return slugs.map(slug => ({ id: slug, slug, name: slug, position: "GOL", baseOverall: 65, potential: 72, age: 20, club: "Club", marketValue: 500_000, marketCurrency: "EUR",
        careerEconomicCells: { salary: { value: "US$ 2.200/semana", source: "EA" } },
        individualAttributes: { unnecessary: 99 } } as unknown as SelectedPlayer))
    } },
  })
  const input = Array.from({ length: 79 }, (_, index) => `player-${index}`)
  const rows = await read(input, "pt", "REAL")
  assert.deepEqual(Array.from(rows, player => player.slug), input)
  assert.equal(peak, 2)
  assert(calls.every(call => call.count <= 24 && call.context === "REAL"))
  assert.deepEqual(rows[0].weeklyWage, { amount: 2200, currency: "USD" })
  assert(!("individualAttributes" in rows[0]))
})

test("squad APIs reject malformed reads and never expose a write operation", async () => {
  let reads = 0
  const route = loadCatalogModule<{ POST: (request: Request) => Promise<Response>; GET?: unknown; PUT?: unknown }>("app/api/squads/players/route.ts", {
    "../../../../services/squadRead.server": { readSquadMembers: async () => { reads++; return [] } },
    "../../../../lib/playerSelections": selections, "../../../../lib/squadBuilder": builder,
  }, { Response })
  const request = (body: unknown) => new Request("https://futscout.invalid/api/squads/players", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  assert.equal((await route.POST(request({ context: "ADMIN", locale: "pt", players: [] }))).status, 400)
  assert.equal((await route.POST(request({ context: "REAL", locale: "pt", players: ["../private"] }))).status, 400)
  assert.equal((await route.POST(request({ context: "GAME", locale: "pt", players: Array.from({ length: 129 }, () => "a") }))).status, 400)
  assert.equal(reads, 0)
  const response = await route.POST(request({ context: "GAME", locale: "pt", players: [] }))
  assert.equal(response.status, 200)
  assert.equal(response.headers.get("Cache-Control"), "private, no-store")
  assert.equal(route.PUT, undefined)
})
import * as catalogParams from "../../../lib/playerCatalogParams"

test("position discovery is Game-only, bounded, read-only and includes free agents without importing private data", async () => {
  let reads=0
  const route=loadCatalogModule<{GET:(request:Request)=>Promise<Response>;POST?:unknown}>("app/api/squads/search/route.ts",{
    "../../../../lib/playerCatalogParams":catalogParams,
    "../../../../services/playerService":{getPlayers:async(params:catalogParams.GetPlayersParams,options:{publicSearch:boolean;locale:string})=>{
      reads++;assert.equal(params.membershipContext,"GAME");assert.equal(params.position,"LD");assert.equal(params.clubState,"FREE_AGENT");assert.equal(params.pageSize,8);assert.equal(options.publicSearch,true)
      return {players:[{id:"one",slug:"one",position:"MC",secondaryPositions:["LD"],baseOverall:70,privateNotes:"hidden",individualAttributes:{hidden:99}}],page:1,totalPages:2}
    }},
  },{Response,URL})
  assert.equal((await route.GET(new Request("https://futscout.invalid/api/squads/search?position=INVALID&locale=pt"))).status,400);assert.equal(reads,0)
  const response=await route.GET(new Request("https://futscout.invalid/api/squads/search?position=LD&locale=pt&free=1&context=REAL"))
  assert.equal(response.status,200);const result=await response.json();assert.equal(result.totalPages,2);assert.deepEqual(result.players[0].secondaryPositions,["LD"]);assert(!("privateNotes" in result.players[0]));assert(!("individualAttributes" in result.players[0]));assert.equal(route.POST,undefined)
})
