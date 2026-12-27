import assert from "node:assert/strict"
import { test } from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { profileScoreTier } from "../../../lib/profileRating"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"

const { default: Rating } = loadCatalogModule<typeof import("../../../app/components/SquadRating")>("app/components/SquadRating.tsx", {
  "./SquadRating.module.css": { badge: "badge", label: "label", value: "value" },
})
const render = (value?: number | null, label = "OVR", compact = false, loading = false) =>
  renderToStaticMarkup(createElement(Rating, { value, label, compact, loading }))

test("squad labels reuse the published score tiers without replacing or rounding a value", () => {
  for (const value of [0, 64, 65, 74, 75, 84, 85, 88.4, 99]) {
    const html = render(value)
    assert.match(html, new RegExp(`data-tier="${profileScoreTier(value)}"`))
    assert(html.includes(`aria-label="OVR: ${value}"`))
    assert(html.includes(`>${value}</strong>`))
  }
})

test("missing potential and overall stay unknown, while pending and known zero remain distinct", () => {
  for (const value of [null, undefined, NaN, Infinity]) {
    const html = render(value, "Potential")
    assert.match(html, /data-tier="unknown"/)
    assert.match(html, /aria-label="Potential: —"/)
    assert.doesNotMatch(html, />0</)
  }
  assert.match(render(undefined, "OVR", false, true), /aria-label="OVR: …"/)
  assert.match(render(0, "OVR", false, true), /aria-label="OVR: 0"/)
})

test("compact pitch ratings keep an explicit label; both locales keep potential separate from OVR", () => {
  assert.match(render(81, "OVR", true), /data-compact="true"/)
  for (const label of ["Potencial", "Potential"]) {
    const html = render(87, label)
    assert(html.includes(`>${label}</span>`))
    assert(html.includes(`aria-label="${label}: 87"`))
    assert.doesNotMatch(html, /OVR|Estimated|Estimado/)
  }
})

test("plain potential keeps its accessible label and numeric score without a visual badge label", () => {
  const html = renderToStaticMarkup(createElement(Rating, { value: 73, label: "Potencial", plain: true }))
  assert.match(html, /data-plain="true"/)
  assert.match(html, /aria-label="Potencial: 73"/)
  assert.match(html, />73<\/strong>/)
})
