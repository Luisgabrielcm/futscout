import assert from "node:assert/strict"
import { test } from "node:test"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import type { SelectedPlayer } from "../../../types/playerSelection"
import type { readSquadMembers } from "../../../services/squadRead.server"
import * as planning from "../../../lib/squadPlanning"
import * as builder from "../../../lib/squadBuilder"
import * as selections from "../../../lib/playerSelections"

test("club creation returns a complete roster and usable native proof without internal source digests", async () => {
  const {GET}=loadCatalogModule<{GET:(request:Request)=>Promise<Response>}>('app/api/squads/clubs/route.ts',{
    '../../../../services/clubService':{getClubs:async()=>({clubs:[],total:0,page:1,totalPages:1}),getClubBySlug:async()=>({id:'club',slug:'man-utd',name:'Man Utd',_count:{players:1}}),getClubRoster:async()=>[{slug:'one',position:'ATA',officialOverall:80}]},
    '../../../../lib/prismaReadOnly':{readCatalogueQuery:(read:()=>unknown)=>read()},
    '../../../../lib/playerSelections':selections,'../../../../lib/squadBuilder':builder,
    '../../../../lib/selectedEaCatalog.server':{selectedEaCatalog:()=>({})},
    '../../../../lib/squadNativeLineup':{nativeClubSquadSetup:()=>({formation:'4-3-3',lineup:{'0-1':'one'},source:{kind:'NATIVE',version:'1199',sourceSha256:'protected-source-digest',clubEaId:'native-private-id'}})},
  },{Response,URL})
  const data=await (await GET(new Request('https://futscout.invalid/api/squads/clubs?club=man-utd&context=GAME'))).json()
  assert.equal(data.total,1);assert.deepEqual(data.players,['one'])
  assert.deepEqual(data.setup.source,{kind:'NATIVE',version:'1199'})
  assert(!JSON.stringify(data).includes('protected-source-digest'));assert(!JSON.stringify(data).includes('native-private-id'))
  const real=await (await GET(new Request('https://futscout.invalid/api/squads/clubs?club=man-utd&context=REAL'))).json()
  assert.equal(real.setup,null)
})

test("saved club logos read only approved public sources and do not expose asset records", async () => {
  const reads: string[] = []
  const { GET } = loadCatalogModule<{ GET: (request: Request) => Promise<Response> }>("app/api/squads/clubs/route.ts", {
    "../../../../services/clubService": {
      getClubBySlug: async (slug: string) => { reads.push(slug); return slug === "unknown" ? null : { asset: { sourceUrl: "/approved.svg", privateEvidence: "never-expose" } } },
    },
    "../../../../lib/prismaReadOnly": { readCatalogueQuery: (read: () => unknown) => read() },
    "../../../../lib/playerSelections": selections,
    "../../../../lib/squadBuilder": builder,
    "../../../../lib/selectedEaCatalog.server": { selectedEaCatalog: () => ({}) },
    "../../../../lib/squadNativeLineup": { nativeClubSquadSetup: () => null },
    "../../../../lib/assetPipeline": { resolveAssetSource: (asset: { sourceUrl: string } | undefined) => asset?.sourceUrl ?? null },
  }, { Response, URL })
  const response = await GET(new Request("https://futscout.invalid/api/squads/clubs?context=GAME&logo=club-one&logo=club-one&logo=unknown"))
  assert.equal(response.status, 200)
  assert.equal(response.headers.get("Cache-Control"), "private, no-store")
  assert.deepEqual(await response.json(), { logos: [{ slug: "club-one", src: "/approved.svg" }, { slug: "unknown", src: null }] })
  assert.deepEqual(reads, ["club-one", "unknown"])
  const tooMany = "https://futscout.invalid/api/squads/clubs?context=GAME&" + Array.from({ length: 17 }, () => "logo=club-one").join("&")
  assert.equal((await GET(new Request(tooMany))).status, 400)
  assert.equal((await GET(new Request("https://futscout.invalid/api/squads/clubs?context=GAME&logo=..%2Fprivate"))).status, 400)
})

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
        fcIq:{status:"SPECIALIZED",roles:[{code:1,position:"GOL",name:"Goleiro",familiarity:"+",rosterVersion:"private-version",evidence:"NATIVE_ROSTER_CODE"}],unresolved:[999]},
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
  assert.equal(rows[0].candidatePresentation?.salary?.value, "US$ 2,2K")
  assert.equal(rows[0].candidatePresentation?.market?.value, "€ 500K")
  assert.equal(rows[0].candidatePresentation?.clause.state, "UNKNOWN")
  assert(!JSON.stringify(rows[0].candidatePresentation).includes('"source"'))
  assert(!("individualAttributes" in rows[0]))
  assert.equal(rows[0].fcIq?.unresolvedCount,1)
  assert(!JSON.stringify(rows[0]).includes('private-version'))
  assert(!JSON.stringify(rows[0]).includes('NATIVE_ROSTER_CODE'))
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
  for (const lineupVersion of [12, {}, "", "x".repeat(13)]) assert.equal((await route.POST(request({ context: "GAME", locale: "pt", players: [], lineupVersion }))).status, 400)
  assert.equal(reads, 0)
  const response = await route.POST(request({ context: "GAME", locale: "pt", players: [] }))
  assert.equal(response.status, 200)
  assert.equal(response.headers.get("Cache-Control"), "private, no-store")
  assert.equal(route.PUT, undefined)
})

test("native lineup proof is version-bound on the server and exposes only a boolean", async () => {
  let available = true, reads = 0
  const { readSquadMembers: read } = loadCatalogModule<{ readSquadMembers: typeof readSquadMembers }>("services/squadRead.server.ts", {
    "server-only": {}, "../lib/squadPlanning": planning, "../lib/squadBuilder": builder, "../lib/playerSelections": selections,
    "../lib/publicEconomicOverlay": { confirmedEconomicFreeAgent: () => false, zeroGameSalary: () => false },
    "../lib/wagePublication": { wagePresentation: () => null },
    "./playerSelectionService": { getContextualSelectedPlayers: async () => {
      reads++
      return [{ id:"one",slug:"one",name:"One",position:"ATA",baseOverall:80,potential:84,age:22,club:"Club",marketValue:null,
        eaAvailability:{available,version:"1199",edition:"FC27",internalEvidence:"must-not-leak"} } as unknown as SelectedPlayer]
    } },
  })
  const current = (await read(["one"],"pt","GAME","1199"))[0]
  assert.equal(current.nativeLineupCurrent,true)
  assert.equal((await read(["one"],"pt","GAME","1198"))[0].nativeLineupCurrent,false)
  assert.equal((await read(["one"],"pt","GAME"))[0].nativeLineupCurrent,false)
  assert.equal((await read(["one"],"pt","REAL","1199"))[0].nativeLineupCurrent,false)
  available=false
  assert.equal((await read(["one"],"pt","GAME","1199"))[0].nativeLineupCurrent,false)
  assert.equal(reads,5)
  assert.doesNotMatch(JSON.stringify(current),/eaAvailability|1199|edition|internalEvidence|must-not-leak/)
})
import * as catalogParams from "../../../lib/playerCatalogParams"

test("position discovery respects context, stays bounded and projects only public fields", async () => {
  let reads=0
  const route=loadCatalogModule<{GET:(request:Request)=>Promise<Response>;POST?:unknown}>("app/api/squads/search/route.ts",{
    "../../../../lib/playerCatalogParams":catalogParams,
    "../../../../services/playerService":{getPlayers:async(params:catalogParams.GetPlayersParams,options:{publicSearch:boolean;locale:string})=>{
      reads++;assert.equal(params.membershipContext,"REAL");assert.equal(params.economicContext,"REAL");assert.equal(params.position,"LD");assert.equal(params.clubState,"FREE_AGENT");assert.equal(params.pageSize,12);assert.equal(options.publicSearch,true)
      return {players:[{id:"one",slug:"one",position:"MC",secondaryPositions:["LD"],baseOverall:70,potential:82,club:{name:"Club"},marketValue:1_500_000,
        careerEconomicCells:{salary:{value:"€ 5.000/semana",source:"Estimado · private method",sourceUrl:"private"},contract:null,clause:{value:"Sem cláusula",source:"private receipt"}},
        privateNotes:"hidden",individualAttributes:{hidden:99}}],page:1,totalPages:2}
    }},
  },{Response,URL})
  assert.equal((await route.GET(new Request("https://futscout.invalid/api/squads/search?position=INVALID&locale=pt"))).status,400);assert.equal(reads,0)
  const response=await route.GET(new Request("https://futscout.invalid/api/squads/search?position=LD&locale=pt&free=1&context=REAL"))
  assert.equal(response.status,200);const result=await response.json();assert.equal(result.totalPages,2);assert.deepEqual(result.players[0].secondaryPositions,["LD"]);assert(!("privateNotes" in result.players[0]));assert(!("individualAttributes" in result.players[0]));assert.equal(route.POST,undefined)
  assert.equal(reads,1)
  assert.equal(result.players[0].potential,82)
  assert.equal(result.players[0].candidatePresentation.context,"REAL")
  assert.equal(result.players[0].candidatePresentation.salary.value,"€ 5K")
  assert.equal(result.players[0].candidatePresentation.salary.estimated,true)
  assert.equal(result.players[0].candidatePresentation.clause.state,"NONE")
  assert(!JSON.stringify(result).includes("private"))
})

test("discovery reuses validated catalogue filters, permits broadening position and rejects invalid context", async () => {
  const seen: catalogParams.GetPlayersParams[] = []
  const route=loadCatalogModule<{GET:(request:Request)=>Promise<Response>}>("app/api/squads/search/route.ts",{
    "../../../../lib/playerCatalogParams":catalogParams,
    "../../../../services/playerService":{getPlayers:async(params:catalogParams.GetPlayersParams)=>{
      seen.push(params);return {players:[],page:params.page,totalPages:1}
    }},
  },{Response,URL})
  assert.equal((await route.GET(new Request("https://futscout.invalid/api/squads/search?locale=en&context=INVALID"))).status,400)
  assert.equal(seen.length,0)
  const response=await route.GET(new Request("https://futscout.invalid/api/squads/search?locale=en&context=GAME&position=&maxAge=25&minOverall=80&currentClub=club-id&league=league-slug&sort=name-asc&page=2"))
  assert.equal(response.status,200)
  assert.equal(seen[0].position,undefined)
  assert.equal(seen[0].pageSize,12)
  assert.equal(seen[0].maxAge,25)
  assert.equal(seen[0].minOverall,80)
  assert.equal(seen[0].currentClub,"club-id")
  assert.equal(seen[0].league,"league-slug")
  assert.equal(seen[0].sort,"name-asc")
  assert.equal(seen[0].page,2)
})

test("discovery filters reuse existing context-specific search options without loading players", async () => {
  let reads=0
  const route=loadCatalogModule<{GET:(request:Request)=>Promise<Response>}>("app/api/squads/search/route.ts",{
    "../../../../lib/playerCatalogParams":catalogParams,
    "../../../../services/playerService":{
      getPlayers:async()=>{throw Error("UNEXPECTED_PLAYER_READ")},
      getPlayerSearchOptions:async(context:string)=>{reads++;assert.equal(context,"REAL");return {clubs:[{id:"one",name:"Club",league:"league"}],leagues:[{slug:"league",name:"League"}]}},
    },
  },{Response,URL})
  const response=await route.GET(new Request("https://futscout.invalid/api/squads/search?locale=pt&context=REAL&options=1"))
  assert.equal(response.status,200);assert.equal(reads,1)
  assert.equal((await response.json()).clubs[0].name,"Club")
})
