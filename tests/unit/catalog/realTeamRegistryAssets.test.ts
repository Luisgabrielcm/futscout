import test from "node:test"
import assert from "node:assert/strict"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { cache } from "react"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { jointFixture } from "../../fixtures/jointTransfer"
import type { BoundClub } from "../../../lib/jointTransferContexts"
import { jointTransferViews } from "../../../lib/jointTransferContexts"
import type { AssetReference } from "../../../lib/assetPipeline"
import type { PlayerRealLifeProfile } from "../../../types/playerRealLife"
const { default: Teams } = loadCatalogModule<typeof import("../../../app/components/PlayerRealTeams")>("app/components/PlayerRealTeams.tsx", {})
const views = jointTransferViews(jointFixture(), "2026-11-16")
const club = views.real!.playingClub! as BoundClub
const asset = (kind: "club" | "league", id: string): AssetReference => ({
  identity: { entityType: kind, provider: "fixture", providerEntityId: id, assetType: kind === "club" ? "CREST" : "LOGO" },
  entityId: id, sourceUrl: "/" + kind + "/approved.svg", version: 1, fetchedAt: "2026-12-14T00:00:00Z",
  rightsStatus: "APPROVED", displayPolicy: "DISPLAY_ALLOWED", status: "ACTIVE",
})
const player: PlayerRealLifeProfile = { id: "p", slug: "p", name: "Player", imageUrl: null, nationality: null,
  eaCatalogClub: null, approvedCurrentClub: null, transferContexts: views,
  realTeamAssets: { clubId: club.id, leagueId: club.league!.id, leagueContext: club.league, club: asset("club", club.id), league: asset("league", club.league!.id) } }
for (const locale of ["pt", "en"] as const) {
  test("Real membership consumes its Registry IDs, independently of old approval: " + locale, () => {
    const before = JSON.stringify(player)
    const html = renderToStaticMarkup(createElement(Teams, { locale, player }))
    assert.match(html, /src="[/]club[/]approved.svg"/)
    assert.match(html, /src="[/]league[/]approved.svg"/)
    assert.equal(JSON.stringify(player), before)
  })
  test("Confirmed league without public slug still displays its approved logo: " + locale, () => {
    const copy = structuredClone(player)
    ;copy.realTeamAssets!.leagueContext!.slug = null
    ;(copy.transferContexts!.real!.playingClub as BoundClub).league!.slug = null
    const html = renderToStaticMarkup(createElement(Teams, { locale, player: copy }))
    assert.match(html, /src="[/]league[/]approved.svg"/)
    assert.doesNotMatch(html, /href="[^"]*[/]ligas[/]/)
  })
  test("Legacy approved club keeps its Registry assets: " + locale, () => {
    const legacy: PlayerRealLifeProfile = { ...player, transferContexts: undefined, realTeamAssets: undefined,
      approvedCurrentClub: { id: club.id, name: club.name, slug: "benfica", imageUrl: null,
        asset: asset("club", club.id), league: { id: club.league!.id, name: club.league!.name, slug: "liga-portugal", asset: asset("league", club.league!.id) } } }
    const html = renderToStaticMarkup(createElement(Teams, { locale, player: legacy }))
    assert.match(html, /src="[/]club[/]approved.svg"/)
    assert.match(html, /src="[/]league[/]approved.svg"/)
  })
  for (const mode of ["missing", "blocked", "different-id", "unknown"] as const) test("Real artwork fallback: " + locale + ": " + mode, () => {
    const copy = structuredClone(player)
    if (mode === "missing") { copy.realTeamAssets!.club = null; copy.realTeamAssets!.league = null }
    if (mode === "blocked") { copy.realTeamAssets!.club = { ...copy.realTeamAssets!.club!, displayPolicy: "DISPLAY_BLOCKED" }; copy.realTeamAssets!.league = { ...copy.realTeamAssets!.league!, displayPolicy: "DISPLAY_BLOCKED" } }
    if (mode === "different-id") { copy.realTeamAssets!.clubId = "homonym" }
    if (mode === "unknown") { copy.transferContexts!.real!.clubState = "UNKNOWN"; copy.transferContexts!.real!.playingClub = null }
    const html = renderToStaticMarkup(createElement(Teams, { locale, player: copy }))
    assert.doesNotMatch(html, /src="[/](club|league)[/]approved.svg"/)
    if (mode === "unknown") {
      assert.match(html, /Clube não confirmado|Club not confirmed/)
      assert.doesNotMatch(html, /brandAssetFallback-(club|league)/)
    } else {
      assert.match(html, /brandAssetFallback-club/)
      assert.match(html, /brandAssetFallback-league/)
    }
  })
}
test("Real reader requests authenticated club and league IDs without writes or name matching", async () => {
  let requested: { clubIds: string[]; leagueIds: string[] } | undefined
  const row = { id: "p", externalId: "276528", slug: "p", name: "Player", nationality: null, imageUrl: null,
    eaImportVisibility: "PUBLIC", realLifeStats: [], club: null, approvedCurrentClub: null }
  const leanViews = structuredClone(views)
  leanViews.real!.playingClub = { id: club.id, name: club.name }
  const service = loadCatalogModule<typeof import("../../../services/playerRealLifeService")>("services/playerRealLifeService.ts", {
    "server-only": {}, react: { cache },
    "../lib/realStatisticDigest.server": { verifyRealStatisticEvidence: () => false },
    "../lib/prisma": { prisma: { player: { findUnique: async () => row } } },
    "../lib/jointTransferContexts": { jointReadConfiguration: () => true },
    "../lib/clubContextReadGate": { canReadClubContexts: () => false },
    "./jointTransferRead.server": { readJointTransferSelections: async () => new Map([[row.externalId, { views: leanViews, payload: jointFixture() }]]) },
    "./brandAssetReadService": { getBrandAssetsForEntities: async (input: typeof requested) => {
      requested = input
      return { clubs: new Map([[club.id, asset("club", club.id)]]), leagues: new Map([[club.league!.id, asset("league", club.league!.id)]]) }
    } },
  })
  const result = await service.getPlayerRealLifeBySlug("p")
  assert.deepEqual(JSON.parse(JSON.stringify(requested)),  { clubIds: [club.id], leagueIds: [club.league!.id] })
  assert.equal(result?.realTeamAssets?.club?.entityId, club.id)
  assert.equal(result?.realTeamAssets?.league?.entityId, club.league!.id)
  assert.equal(result?.transferContexts, leanViews)
  assert.equal(result?.realTeamAssets?.leagueContext?.id, club.league!.id)
})
