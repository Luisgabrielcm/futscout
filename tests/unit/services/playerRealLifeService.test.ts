import assert from "node:assert/strict"
import { test } from "node:test"
import { cache } from "react"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"

test("real-life reader selects only approved Current Club V2 and performs no writes", async () => {
  let query: unknown
  const writes: string[] = []
  const row = {
    id: "player-rodri", slug: "rodri", name: "Rodri", imageUrl: null, nationality: "Spain", eaImportVisibility: "PUBLIC",
    club: { id: "club-city", slug: "manchester-city", name: "Manchester City", league: { id: "league-pl", slug: "premier-league", name: "Premier League" } },
    approvedCurrentClub: { approvedClub: {
      id: "club-barcelona", slug: "barcelona", name: "Barcelona", imageUrl: null,
      league: { id: "league-laliga", slug: "laliga", name: "LaLiga" },
    } },
  }
  const service = loadCatalogModule<typeof import("../../../services/playerRealLifeService")>("services/playerRealLifeService.ts", {
    "../lib/realStatisticDigest.server": { verifyRealStatisticEvidence: () => false },
    "server-only": {}, react: { cache },
    "../lib/prisma": { prisma: { player: {
      findUnique: async (args: unknown) => { query = args; return row },
      create: () => writes.push("create"), update: () => writes.push("update"),
    } } },
    "./brandAssetReadService": { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) },
  })
  const result = await service.getPlayerRealLifeBySlug("rodri")
  assert.equal(result?.eaCatalogClub?.name, "Manchester City")
  assert.equal(result?.approvedCurrentClub?.name, "Barcelona")
  assert.deepEqual(writes, [])
  assert.match(JSON.stringify(query), /approvedCurrentClub/)
  assert.doesNotMatch(JSON.stringify(query), /transferObservations|currentClubProposals|evidenceHash/)
})

test("real-life reader returns null approved club and null player honestly", async () => {
  let result: unknown = { approvedCurrentClub: { approvedClub: null } }
  const service = loadCatalogModule<typeof import("../../../services/playerRealLifeService")>("services/playerRealLifeService.ts", {
    "../lib/realStatisticDigest.server": { verifyRealStatisticEvidence: () => false },
    "server-only": {}, react: { cache }, "../lib/prisma": { prisma: { player: { findUnique: async () => result } } },
    "./brandAssetReadService": { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) },
  })
  result = { id: "p", slug: "salah", name: "Salah", imageUrl: null, nationality: null, club: null, approvedCurrentClub: null, eaImportVisibility: "PUBLIC" }
  assert.equal((await service.getPlayerRealLifeBySlug("salah"))?.approvedCurrentClub, null)
  result = null
  assert.equal(await service.getPlayerRealLifeBySlug("missing"), null)
})

test("page and metadata share one real-life profile read within a request", async () => {
  let dbReads = 0
  let assetReads = 0
  const memoize = <T extends (slug: string) => Promise<unknown>>(fn: T): T => {
    const results = new Map<string, ReturnType<T>>()
    return ((slug: string) => {
      if (!results.has(slug)) results.set(slug, fn(slug) as ReturnType<T>)
      return results.get(slug)!
    }) as unknown as T
  }
  const service = loadCatalogModule<typeof import("../../../services/playerRealLifeService")>("services/playerRealLifeService.ts", {
    "../lib/realStatisticDigest.server": { verifyRealStatisticEvidence: () => false },
    "server-only": {}, react: { cache: memoize },
    "../lib/prisma": { prisma: { player: { findUnique: async () => {
      dbReads++
      return { id: "p", slug: "player", name: "Player", imageUrl: null, nationality: null, eaImportVisibility: "PUBLIC",
        realLifeStats: [], club: null, approvedCurrentClub: null }
    } } } },
    "./brandAssetReadService": { getBrandAssetsForEntities: async () => {
      assetReads++
      return { clubs: new Map(), leagues: new Map() }
    } },
  })
  const [page, metadata] = await Promise.all([
    service.getPlayerRealLifeBySlug("player"), service.getPlayerRealLifeBySlug("player"),
  ])
  assert.equal(page, metadata)
  assert.equal(dbReads, 1)
  assert.equal(assetReads, 1)
})
