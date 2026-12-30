import assert from "node:assert/strict"
import test from "node:test"
import { cache } from "react"
import * as directory from "../../../lib/directoryCatalogParams"
import * as aliases from "../../../services/clubIdentityAliases"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"

const league = { id: "bundesliga", name: "Bundesliga", slug: "bundesliga" }
const placeholder = { id: "placeholder", name: "Bayer Leverkusen", slug: "bayer-leverkusen",
  externalId: "mock-bayer-leverkusen", apiFootballId: null, leagueId: league.id, league, imageUrl: null, _count: { players: 0 } }
const target = { ...placeholder, id: "target", name: "Leverkusen", slug: "leverkusen",
  externalId: "32", apiFootballId: 168, _count: { players: 26 } }
type Row = Omit<typeof target, "apiFootballId"> & { apiFootballId: number | null }
type Query = { where: { id?: { in: string[] }; AND?:{id:{in:string[]}}[];name?: { contains: string }; OR?: ({ name?: { contains: string }; id?: { in: string[] } })[] }; skip?: number; take?: number; orderBy?: { name?: string }[] }
function fixture(rows: Row[]) {
  const queries: Query[] = []
  const asset = { marker: "canonical-crest" }
  function filter(q: Query) {
    return rows.filter(row => (!q.where.id || q.where.id.in.includes(row.id)) && (!q.where.AND||q.where.AND.every(clause=>clause.id.in.includes(row.id))) && (!q.where.name || row.name.toLowerCase().includes(q.where.name.contains.toLowerCase())) &&
      (!q.where.OR || q.where.OR.some(term => term.id?.in.includes(row.id) || term.name && row.name.toLowerCase().includes(term.name.contains.toLowerCase()))))
  }
  const service = loadCatalogModule<typeof import("../../../services/clubService")>("services/clubService.ts", {
    "server-only": {}, react: { cache }, "../lib/directoryCatalogParams": directory,
    "./playerService": {}, "./clubIdentityAliases": aliases,
    './searchEntities.server':{getSearchEntities:async()=>({clubs:rows,leagues:[]})},
    "../lib/prisma": { prisma: { club: {
      findUnique: async ({ where }: { where: { slug?: string; apiFootballId?: number } }) => rows.find(row => where.slug ? row.slug === where.slug : row.apiFootballId === where.apiFootballId) ?? null,
      count: async (q: Query) => { queries.push(q); return filter(q).length },
      findMany: async (q: Query) => { queries.push(q); const sorted = filter(q).sort((a,b) => a.name.localeCompare(b.name) * (q.orderBy?.[0].name === "desc" ? -1 : 1)); return sorted.slice(q.skip ?? 0, q.take ? (q.skip ?? 0) + q.take : undefined) },
    }, $queryRaw: async () => rows.flatMap(row => Array.from({ length: row._count.players }, (_, index) => ({
      id: row.id + "-" + index, externalId: null, clubId: row.id, position: "MC", overall: 65,
    }))) } },
    "./brandAssetReadService": { getBrandAssetsForEntities: async () => ({ clubs: new Map([[target.id, asset]]), leagues: new Map() }) },
  })
  return { service, queries, asset }
}

for (const sort of ["name-asc", "name-desc", "best"]) test(`directory deduplicates verified Bayer before pagination: ${sort}`, async () => {
  const others = Array.from({ length: 25 }, (_, i) => ({ ...placeholder, id: `other-${i}`, name: `Club ${i}`, slug: `club-${i}`, externalId: `other-${i}`, _count: { players: 1 } }))
  const f = fixture([placeholder, target, ...others])
  const first = await f.service.getClubs({ league: "bundesliga", sort })
  const second = await f.service.getClubs({ league: "bundesliga", sort, page: 2 })
  const all = [...first.clubs, ...second.clubs]
  assert.equal(first.total, 26)
  assert.equal(first.clubs.length, 24)
  assert.equal(second.clubs.length, 2)
  assert.equal(new Set(all.map(row => row.id)).size, 26)
  assert.equal(all.some(row => row.id === placeholder.id), false)
  assert.equal(all.filter(row => row.id.startsWith("other-")).length, 25)
  const bayer = all.find(row => row.id === target.id)!
  assert.equal(bayer._count.players, 26)
  assert.equal(bayer.slug, "bayer-leverkusen")
  assert.equal(bayer.asset, f.asset)
  assert.equal((await f.service.getClubBySlug(bayer.slug))?.id, bayer.id)
  assert.deepEqual(f.queries[0].where, f.queries[1].where)
})

test("legacy search resolves the canonical identity without a duplicate", async () => {
  const f = fixture([placeholder, target])
  const result = await f.service.getClubs({ search: "Bayer" })
  assert.equal(result.total, 1)
  assert.equal(result.clubs[0].id, target.id)
})

test('import endpoint forwards context and page, reports total and exposes no alias registry',async()=>{
  const route=loadCatalogModule<typeof import('../../../app/api/squads/clubs/route')>('app/api/squads/clubs/route.ts',{
    '../../../../services/clubService':{getClubs:async(input:directory.DirectoryInput,options:{careerDirectory:boolean})=>{
      assert.equal(input.search,'United');assert.equal(input.page,'2');assert.equal(input.membershipContext,'REAL');assert.equal(options.careerDirectory,false)
      return {clubs:[{slug:'man-utd',name:'Man Utd',_count:{players:30},asset:null,privateNotes:'internal'}],page:2,totalPages:2,total:28}
    }},
    '../../../../lib/prismaReadOnly':{},'../../../../lib/playerSelections':{},'../../../../lib/squadNativeLineup':{},
    '../../../../lib/selectedEaCatalog.server':{},'../../../../lib/squadBuilder':{SQUAD_PLAYER_LIMIT:128},
  },{Response,URL})
  const response=await route.GET(new Request('https://futscout.invalid/api/squads/clubs?context=REAL&q=United&page=2'))
  assert.equal(response.status,200);assert.equal(response.headers.get('Cache-Control'),'private, no-store')
  assert.deepEqual(await response.json(),{clubs:[{slug:'man-utd',name:'Man Utd',count:30,asset:null}],total:28,page:2,totalPages:2})
})

for (const context of ["GAME", "REAL"] as const) test(`central identity aliases resolve full names before pagination without merging clubs: ${context}`, async () => {
  const united = {...target,id:"cmt997z4k009et4ucd72b4yil",name:"Man Utd",slug:"man-utd",externalId:"11",apiFootballId:33,_count:{players:30}}
  const u21 = {...target,id:"separate-u21",name:"Manchester United U21",slug:"united-u21",externalId:"other-u21",apiFootballId:999,_count:{players:1}}
  const others = Array.from({length:26},(_,i)=>({...target,id:`united-${i}`,name:`A United ${i}`,slug:`united-${i}`,externalId:`other-${i}`,_count:{players:1}}))
  const f=fixture([united,u21,...others])
  for(const search of ["Manchester United","Manchester"," mÁnchester   UNITED ","man utd","MAN UTD"]){
    const result=await f.service.getClubs({search,membershipContext:context})
    assert.equal(result.clubs.filter(c=>c.id===united.id).length,1,search)
    assert.equal(result.clubs.find(c=>c.id===united.id)?._count.players,30)
  }
  const page1=await f.service.getClubs({search:"United",membershipContext:context})
  const page2=await f.service.getClubs({search:"United",membershipContext:context,page:2})
  assert.equal(page1.total,28);assert.equal(page1.totalPages,2)
  assert.equal(page1.clubs.length,24);assert.equal(page2.clubs.length,4)
  assert.equal(page2.clubs.filter(c=>c.id===united.id).length,1)
  assert.equal(new Set([...page1.clubs,...page2.clubs].map(c=>c.id)).size,28)
  assert.equal((await f.service.getClubBySlug('man-utd',context))?.id,united.id)
  assert.equal((await f.service.getClubs({search:'nonexistent',membershipContext:context})).total,0)
  assert.equal((await f.service.getClubs({search:'',membershipContext:context})).total,28)
  assert.deepEqual(f.queries.at(-1)?.where,f.queries.at(-2)?.where)
})

for (const [label, rows] of [
  ["missing target", [placeholder]],
  ["wrong EA identity", [placeholder, { ...target, externalId: "168" }]],
  ["different league", [placeholder, { ...target, leagueId: "other" }]],
  ["placeholder has players", [{ ...placeholder, _count: { players: 1 } }, target]],
] as const) test(`directory only displays eligible memberships when alias is unsafe: ${label}`, async () => {
  const f = fixture([...rows])
  const eligible = rows.filter(row => row._count.players > 0).map(row => row.id).sort()
  const result = await f.service.getClubs()
  assert.deepEqual([...result.clubs.map(row => row.id)].sort(), eligible)
  assert.equal((await f.service.getClubBySlug(placeholder.slug))?.id, placeholder.id)
})
