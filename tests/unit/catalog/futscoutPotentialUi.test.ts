import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"
import { potentialUiViews } from "../../helpers/futscoutPotentialUi"
import { catalogPlayer } from "../../fixtures/catalogPlayer"
import { mapDatabasePlayer } from "../../../mappers/mapDatabasePlayer"
import { readFutscoutPotential } from "../../../lib/futscoutPotential/read"
import { createOfficialLineupReadStore } from "../../../services/officialLineupReadRepository"
import type { PrismaClient } from "../../../app/generated/prisma/client"

// Authoritative values from the verified native fallback roster.
const cases = [
  ["Lamine Yamal", "277643", 95], ["Pedri", "251854", 93],
  ["Jude Bellingham", "252371", 93], ["Kylian Mbappé", "239085", 93],
  ["Robert Lewandowski", "188545", 92], ["Wojciech Szczęsny", "186153", 87],
  ["Virgil van Dijk", "203376", 91],
] as const

function assertPotential(html: string, displayed: string, centeredComparison = false) {
  if (centeredComparison) assert.match(html, new RegExp(`data-indicator="potential"><td[^>]*>${displayed}</td><th scope="row">Potencial</th><td>—</td>`))
  else assert.match(html, new RegExp(`(?:Potencial|POTENCIAL)</(?:span|dt|th)>[\\s\\S]*?(?:<strong>|<dd>|<td[^>]*>)(?:<a[^>]*>)?${displayed}(?:</a>)?(?:</strong>|</dd>|</td>)`))
  assert.doesNotMatch(html, /legacyPotential|potentialReadState|futurePeak|MISSING_CURRENT|EXPERIMENTAL/)
}
for (const [name, externalId, expected] of cases) {
  test(`${name}: every existing display receives native potential ${expected}`, () => {
    const row = catalogPlayer({ name, externalId, potential: 17, currentFutscoutPotential: {
      estimate: { status: "EXPERIMENTAL", modelVersion: "potential-model-e-v1", inputOverall: 80, potentialRaw: 98 },
    } })
    const player = { ...mapDatabasePlayer(row), ...readFutscoutPotential(row) }
    for (const [view, html] of Object.entries(potentialUiViews(player))) {
      assertPotential(html, String(expected), view === 'comparison')
      assert.doesNotMatch(html, />17<|>98</)
    }
  })
}
test("every display preserves null even when legacy and futurePeak exist", () => {
  const player = { ...mapDatabasePlayer(catalogPlayer({ potential: 97 })),
    potential: null, legacyPotential: 97, potentialReadState: "MISSING_CURRENT" as const,
    futscoutPotential: { futurePeak: 98, modelVersion: "potential-model-e-v1", status: "EXPERIMENTAL" } }
  for (const [view, html] of Object.entries(potentialUiViews(player))) {
    assertPotential(html, "—", view === 'comparison')
    assert.doesNotMatch(html, />97<|>98</)
  }
})
test("visual sources cannot read legacyPotential/futurePeak/technical state", () => {
  for (const file of ["PlayerCard", "PlayerHeader", "PlayerOverview", "PlayerComparison", "ClubExperience", "OfficialLineupPanel", "PlayersSearch"]) {
    assert.doesNotMatch(readFileSync(`app/components/${file}.tsx`, "utf8"), /legacyPotential|futurePeak|potentialReadState/)
  }
})
test("official bench repository reads native potential and preserves stored fallback in one batched read", async () => {
  let reads = 0
  const db = { player: { findMany: async (args: { select: Record<string, unknown> }) => {
    reads++; assert.ok(args.select.externalId); assert.ok(args.select.potential)
    return [{ id: "fixture", externalId: "188545", potential: 97, currentFutscoutPotential: { estimate: {
      status: "EXPERIMENTAL", modelVersion: "potential-model-e-v1", inputOverall: 88, potentialRaw: 86.57,
    } } }, { id: "absent", potential: 99, currentFutscoutPotential: null }]
  } } } as unknown as PrismaClient
  const rows = await createOfficialLineupReadStore(db, new Date("2026-09-30T00:00:00Z")).readPlayersByApiIds([1, 2])
  assert.equal(reads, 1)
  assert.equal(rows[0].potential, 92)
  assert.equal(rows[1].potential, 99)
})
