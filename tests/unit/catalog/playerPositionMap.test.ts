import assert from "node:assert/strict"
import test from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { catalogPlayer } from "../../fixtures/catalogPlayer"
import { mapDatabasePlayer } from "../../../mappers/mapDatabasePlayer"
import { getPlayerProfilePositions } from "../../../lib/playerProfilePositions"
import { calculatePositionOverall } from "../../../utils/calculatePositionOverall"

const { default: Positions } = loadCatalogModule<typeof import("../../../app/components/PlayerPositions")>(
  "app/components/PlayerPositions.tsx", {
    "../../lib/playerProfilePositions": { getPlayerProfilePositions },
    "../../utils/calculatePositionOverall": { calculatePositionOverall },
  },
)

for (const locale of ["pt", "en"] as const) {
  test(`${locale}: initial position map identifies every EA secondary and no inferred secondary`, () => {
    const player = { ...mapDatabasePlayer(catalogPlayer()), position: "ATA" as const }
    const render = (secondaryPositions: typeof player.secondaryPositions) =>
      renderToStaticMarkup(createElement(Positions, { locale, player: { ...player, secondaryPosition: undefined, secondaryPositions } }))
    const html = render(["PE", "SA", "ME", "MD"])
    for (const position of ["PE", "SA", "ME", "MD"]) {
      assert.match(html, new RegExp(`data-position="${position}" data-position-type="secondary"`))
    }
    for (const label of locale === "pt" ? ["SA", "ME", "MD"] : ["CF", "LM", "RM"]) assert.ok(html.includes(`>${label}<`))
    assert.doesNotMatch(render([]), /data-position-type="secondary"|positionTypeLabel secondary/)
  })
}
