import assert from "node:assert/strict"
import test from "node:test"
import * as selections from "../../../lib/playerSelections"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"

function delayedCatalogue() {
  const effects: (() => (() => void) | void)[] = []
  const frames = new Map<number, () => void>()
  const timers = new Map<number, () => void>()
  const observers: { notify: () => void }[] = []
  const scrolls: number[] = []
  let sequence = 0, available = false
  const card = { dataset: {} as Record<string, string>, setAttribute: () => {} }
  class Observer {
    private connected = false
    constructor(callback: () => void) { observers.push({ notify: () => { if (this.connected) callback() } }) }
    observe() { this.connected = true }
    disconnect() { this.connected = false }
  }
  const { default: Continuity } = loadCatalogModule<typeof import("../../../app/components/CatalogContinuity")>("app/components/CatalogContinuity.tsx", {
    react: { useEffect: (effect: () => (() => void) | void) => effects.push(effect) },
    "../../lib/playerSelections": selections,
    "next/navigation": { usePathname: () => "/pt/jogadores", useSearchParams: () => new URLSearchParams("position=MC") },
  }, {
    MutationObserver: Observer,
    sessionStorage: { getItem: () => JSON.stringify({ query: "position=MC", slug: "fixture-a", y: 900, at: Date.now() }) },
    requestAnimationFrame: (callback: () => void) => { frames.set(++sequence, callback); return sequence },
    cancelAnimationFrame: (id: number) => frames.delete(id),
    window: {
      scrollTo: ({ top }: { top: number }) => scrolls.push(top),
      setTimeout: (callback: () => void) => { timers.set(++sequence, callback); return sequence },
      clearTimeout: (id: number) => timers.delete(id),
    },
    document: {
      body: {}, getElementById: () => null,
      querySelector: () => available ? card : null,
      addEventListener: () => {}, removeEventListener: () => {},
    },
  })
  Continuity()
  const cleanup = effects[0]()
  function flushFrames() {
    const pending = [...frames.values()]
    frames.clear()
    pending.forEach(callback => callback())
  }
  function arrive() { available = true; observers.forEach(observer => observer.notify()); flushFrames() }
  return { scrolls, card, flushFrames, arrive, cleanup, expire: () => [...timers.values()].forEach(callback => callback()) }
}

test("catalogue return restores once after cards arrive beyond the first frame", () => {
  const catalogue = delayedCatalogue()
  catalogue.flushFrames()
  assert.deepEqual(catalogue.scrolls, [])
  catalogue.arrive()
  catalogue.arrive()
  assert.deepEqual(catalogue.scrolls, [900])
  assert.equal(catalogue.card.dataset.lastViewed, "true")
  catalogue.cleanup?.()
})

test("leaving the catalogue cancels pending restoration before late cards arrive", () => {
  const catalogue = delayedCatalogue()
  catalogue.flushFrames()
  catalogue.cleanup?.()
  catalogue.arrive()
  assert.deepEqual(catalogue.scrolls, [])
  assert.equal(catalogue.card.dataset.lastViewed, undefined)
})

test("a missing result stops waiting after the bounded restoration window", () => {
  const catalogue = delayedCatalogue()
  catalogue.flushFrames()
  catalogue.expire()
  catalogue.arrive()
  assert.deepEqual(catalogue.scrolls, [])
  catalogue.cleanup?.()
})
