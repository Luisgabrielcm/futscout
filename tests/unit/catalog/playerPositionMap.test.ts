import assert from "node:assert/strict"
import test from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { catalogPlayer } from "../../fixtures/catalogPlayer"
import { mapDatabasePlayer } from "../../../mappers/mapDatabasePlayer"
import { getBestProfileSecondary } from "../../../lib/playerProfilePositions"

const { default: Positions } = loadCatalogModule<typeof import("../../../app/components/PlayerPositions")>(
  "app/components/PlayerPositions.tsx", {},
)

for (const locale of ["pt", "en"] as const) {
  test(`${locale}: map highlights one registered secondary and scores SA, ME and MD`, () => {
    const player = { ...mapDatabasePlayer(catalogPlayer()), position: "ATA" as const }
    const render = (secondaryPositions: typeof player.secondaryPositions) =>
      renderToStaticMarkup(createElement(Positions, { locale, player: { ...player, secondaryPosition: undefined, secondaryPositions } }))
    const registered = ["PE", "SA", "ME", "MD"] as const
    const secondaryPositions = [...registered]
    const html = render(secondaryPositions)
    const best = getBestProfileSecondary({ ...player, secondaryPosition: undefined, secondaryPositions })
    assert.ok(best && registered.includes(best as typeof registered[number]))
    assert.equal((html.match(/data-position-type="secondary"/g) ?? []).length, 1)
    assert.match(html, new RegExp(`data-position="${best}" data-position-type="secondary"`))
    for (const position of ["SA", "ME", "MD"]) {
      assert.match(html, new RegExp(`data-position="${position}"[^>]*><span class="positionText" data-position-family="${position === 'SA' ? 'attack' : 'midfield'}">[^<]+</span><strong>\\d+</strong>`))
    }
    for (const label of locale === "pt" ? ["SA", "ME", "MD"] : ["CF", "LM", "RM"]) assert.ok(html.includes(`>${label}<`))
    assert.doesNotMatch(render([]), /data-position-type="secondary"|positionTypeLabel secondary/)
  })
}
