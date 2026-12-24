import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { NextRequest } from "next/server"
import { proxy } from "../../../proxy"
import { resolveAssetSource } from "../../../lib/assetPipeline"
import { nativeGameTournaments, publishedGameBrand } from "../../../lib/sharedCatalogueVisuals"
import assets from "../../../lib/fc27NativeCompetitionVisuals.json"

test("native tournament URLs reach the Game route in both languages", async () => {
  for (const locale of ["pt", "en"]) {
    for (const tournament of nativeGameTournaments()) {
      const response = await proxy(new NextRequest(
        `https://futscout.test/${locale}/ligas/${tournament.slug}?membershipContext=GAME`,
      ))
      assert.equal(response.status, 200)
      assert.equal(response.headers.get("x-middleware-next"), "1")
    }
  }
  assert.equal(nativeGameTournaments("EFL Cup")[0]?.id, "ea-tournament-202")
})

test("each native logo matches its asset digest and invalid identities stay blocked", () => {
  assert.equal(assets.length, 11)
  assert(!nativeGameTournaments().some(row => row.id === "resto-do-mundo"))
  for (const row of assets) {
    const asset = publishedGameBrand("league", row.entityId, row.eaId)
    assert(asset)
    assert.equal(resolveAssetSource(asset, "league"), `${row.src}?v=${row.sha256}`)
    assert.equal(publishedGameBrand("league", row.entityId, "0"), null)
    assert.equal(createHash("sha256").update(readFileSync("public" + row.src)).digest("hex"), row.sha256)
    if (row.eaId === "2149") {
      assert.equal(resolveAssetSource({ ...asset, contentHash: "0".repeat(64) }, "league"), null)
    }
  }
})
