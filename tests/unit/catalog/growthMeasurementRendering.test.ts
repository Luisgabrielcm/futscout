import assert from "node:assert/strict"
import test from "node:test"
import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import * as growth from "../../../lib/growthAnalytics"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"

function measurement(preference: growth.AnalyticsPreference, loaded = false) {
  const effects: Array<() => unknown> = []
  const choices: string[] = []
  const host: Record<string, unknown> = { location: { origin: "https://futscout.test" }, addEventListener() {}, removeEventListener() {},
    localStorage: { getItem: () => preference, setItem: (_key: string, value: string) => choices.push(value) },
  }
  let states = 0
  const { default: Measurement } = loadCatalogModule<typeof import("../../../app/components/GrowthMeasurement")>("app/components/GrowthMeasurement.tsx", {
    react: { ...React,
      useState: () => [states++ === 0 ? false : loaded, () => {}],
      useEffect: (effect: () => unknown) => effects.push(effect),
      useMemo: (factory: () => unknown) => factory(),
      useSyncExternalStore: (_subscribe: unknown, snapshot: () => unknown) => snapshot(),
    },
    "next/navigation": { usePathname: () => "/pt/jogadores", useSearchParams: () => new URLSearchParams("search=private-query") },
    "next/script": ({ src }: { src: string }) => React.createElement("script", { src }),
  }, { window: host, document: { cookie: "", addEventListener() {}, removeEventListener() {} } })
  const wrapper = Measurement({ locale: "pt", measurementId: "G-ABC1234567" }) as React.ReactElement<{ locale: "pt"; id: string }>
  const configured = wrapper.type as (props: typeof wrapper.props) => React.ReactNode
  const tree = configured(wrapper.props)
  return { Measurement, tree, effects, choices, host, html: renderToStaticMarkup(tree) }
}

test("measurement with no valid account ID renders nothing", () => {
  const { Measurement } = measurement("unknown")
  for (const id of [undefined, "", "UA-123", "G-<script>"]) assert.equal(Measurement({ locale: "pt", measurementId: id }), null)
})

test("unknown and refused preferences never load a Google tag or queue commands", () => {
  for (const preference of ["unknown", "denied"] as const) {
    const f = measurement(preference, true)
    f.effects.forEach((effect) => effect())
    assert.doesNotMatch(f.html, /<script|googletagmanager/)
    assert.equal(f.host.dataLayer, undefined)
    assert.match(f.html, /Preferências de medição/)
  }
  const initial = measurement("unknown")
  assert.match(initial.html, /Recusar medição/)
  assert.match(initial.html, /Permitir medição/)
})

test("a consented tag queues one sanitized view after loading and revocation blocks immediately", () => {
  const f = measurement("granted", true)
  assert.match(f.html, /src="https:\/\/www.googletagmanager.com\/gtag\/js\?id=G-ABC1234567"/)
  f.effects.forEach((effect) => effect())
  const queue = f.host.dataLayer as IArguments[]
  const commands = queue.map((command) => Array.from(command))
  assert.equal(commands.filter((command) => command[1] === "page_view").length, 1)
  assert.ok(!JSON.stringify(commands).includes("private-query"))

  // The unknown preference displays the same choices used to change consent.
  const choice = measurement("unknown")
  function visit(node: React.ReactNode) {
    if (!React.isValidElement<{ children?: React.ReactNode; onClick?: () => void }>(node)) return
    if (node.type === "button" && node.props.children === "Recusar medição") node.props.onClick?.()
    React.Children.forEach(node.props.children, visit)
  }
  visit(choice.tree)
  assert.deepEqual(choice.choices, ["denied"])
  assert.equal(choice.host["ga-disable-G-ABC1234567"], true)
})
