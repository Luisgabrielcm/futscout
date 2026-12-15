import type { PlayerPlayStyle } from "../types/player"
import type { Locale } from "./i18n/config"
import { getVisualAssetSrc } from "./visualAssets"

// Central registry for authorized original EA FC27 artwork. No provider URL derivation.
export type PlayStyleArtwork = Readonly<Record<string, { normal?: string; plus?: string }>>

// Original normal and gold EA textures; supplier permission reported by the owner.
// Original FutScout SVGs remain on disk as a preserved alternative.
export const playStyleArtwork: PlayStyleArtwork = {
  "anticipate": { normal: "/playstyles/ea-fc27/anticipate.png", plus: "/playstyles/ea-fc27/anticipate-plus.png" },
  "block": { normal: "/playstyles/ea-fc27/block.png", plus: "/playstyles/ea-fc27/block-plus.png" },
  "cross-claimer": { normal: "/playstyles/ea-fc27/cross-claimer.png", plus: "/playstyles/ea-fc27/cross-claimer-plus.png" },
  "dead-ball": { normal: "/playstyles/ea-fc27/dead-ball.png", plus: "/playstyles/ea-fc27/dead-ball-plus.png" },
  "deflector": { normal: "/playstyles/ea-fc27/deflector.png", plus: "/playstyles/ea-fc27/deflector-plus.png" },
  "far-reach": { normal: "/playstyles/ea-fc27/far-reach.png", plus: "/playstyles/ea-fc27/far-reach-plus.png" },
  "far-throw": { normal: "/playstyles/ea-fc27/far-throw.png", plus: "/playstyles/ea-fc27/far-throw-plus.png" },
  "footwork": { normal: "/playstyles/ea-fc27/footwork.png", plus: "/playstyles/ea-fc27/footwork-plus.png" },
  "incisive-pass": { normal: "/playstyles/ea-fc27/incisive-pass.png", plus: "/playstyles/ea-fc27/incisive-pass-plus.png" },
  "intercept": { normal: "/playstyles/ea-fc27/intercept.png", plus: "/playstyles/ea-fc27/intercept-plus.png" },
  "jockey": { normal: "/playstyles/ea-fc27/jockey.png", plus: "/playstyles/ea-fc27/jockey-plus.png" },
  "long-throw": { normal: "/playstyles/ea-fc27/long-throw.png", plus: "/playstyles/ea-fc27/long-throw-plus.png" },
  "pinged-pass": { normal: "/playstyles/ea-fc27/pinged-pass.png", plus: "/playstyles/ea-fc27/pinged-pass-plus.png" },
  "rush-out": { normal: "/playstyles/ea-fc27/rush-out.png", plus: "/playstyles/ea-fc27/rush-out-plus.png" },
  "trickster": { normal: "/playstyles/ea-fc27/trickster.png", plus: "/playstyles/ea-fc27/trickster-plus.png" },
  "power-shot": { normal: "/playstyles/ea-fc27/power-shot.png", plus: "/playstyles/ea-fc27/power-shot-plus.png" },
  "long-ball-pass": { normal: "/playstyles/ea-fc27/long-ball-pass.png", plus: "/playstyles/ea-fc27/long-ball-pass-plus.png" },
  "aerial-fortress": { normal: "/playstyles/ea-fc27/aerial-fortress.png", plus: "/playstyles/ea-fc27/aerial-fortress-plus.png" },
  "press-proven": { normal: "/playstyles/ea-fc27/press-proven.png", plus: "/playstyles/ea-fc27/press-proven-plus.png" },
  "bruiser": { normal: "/playstyles/ea-fc27/bruiser.png", plus: "/playstyles/ea-fc27/bruiser-plus.png" },
  "tiki-taka": { normal: "/playstyles/ea-fc27/tiki-taka.png", plus: "/playstyles/ea-fc27/tiki-taka-plus.png" },
  "chip-shot": { normal: "/playstyles/ea-fc27/chip-shot.png", plus: "/playstyles/ea-fc27/chip-shot-plus.png" },
  "enforcer": { normal: "/playstyles/ea-fc27/enforcer.png", plus: "/playstyles/ea-fc27/enforcer-plus.png" },
  "precision-header": { normal: "/playstyles/ea-fc27/precision-header.png", plus: "/playstyles/ea-fc27/precision-header-plus.png" },
  "low-driven-shot": { normal: "/playstyles/ea-fc27/low-driven-shot.png", plus: "/playstyles/ea-fc27/low-driven-shot-plus.png" },
  "acrobatic": { normal: "/playstyles/ea-fc27/acrobatic.png", plus: "/playstyles/ea-fc27/acrobatic-plus.png" },
  "gamechanger": { normal: "/playstyles/ea-fc27/gamechanger.png", plus: "/playstyles/ea-fc27/gamechanger-plus.png" },
  "first-touch": { normal: "/playstyles/ea-fc27/first-touch.png", plus: "/playstyles/ea-fc27/first-touch-plus.png" },
  "inventive": { normal: "/playstyles/ea-fc27/inventive.png", plus: "/playstyles/ea-fc27/inventive-plus.png" },
  "technical": { normal: "/playstyles/ea-fc27/technical.png", plus: "/playstyles/ea-fc27/technical-plus.png" },
  "relentless": { normal: "/playstyles/ea-fc27/relentless.png", plus: "/playstyles/ea-fc27/relentless-plus.png" },
  "slide-tackle": { normal: "/playstyles/ea-fc27/slide-tackle.png", plus: "/playstyles/ea-fc27/slide-tackle-plus.png" },
  "finesse-shot": { normal: "/playstyles/ea-fc27/finesse-shot.png", plus: "/playstyles/ea-fc27/finesse-shot-plus.png" },
  "rapid": { normal: "/playstyles/ea-fc27/rapid.png", plus: "/playstyles/ea-fc27/rapid-plus.png" },
  "quick-step": { normal: "/playstyles/ea-fc27/quick-step.png", plus: "/playstyles/ea-fc27/quick-step-plus.png" },
  "whipped-pass": { normal: "/playstyles/ea-fc27/whipped-pass.png", plus: "/playstyles/ea-fc27/whipped-pass-plus.png" },
}
export function getPlayStyleIcon(key: string, isPlus: boolean, artwork: PlayStyleArtwork = playStyleArtwork): string | null {
  const src = artwork[key]?.[isPlus ? "plus" : "normal"]
  return getVisualAssetSrc(src, "asset")
}

export type PlayStyleVisual = {
  playStyleKey: string
  displayName: string
  isPlus: boolean
  iconSrc: string | null
}

export function normalizePlayStyleKey(value: string): string {
  return value.replace(/([a-z])([A-Z])/g, "$1-$2")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .trim().toLowerCase().replace(/(?:\+|[\s_-]+plus)$/, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
}

// Central registry; aliases are exact, never fuzzy. Provider artwork is never
// synthesized. Native identity bindings are recorded in the publication manifest.
export const styles: { key: string; name: string; aliases?: string[] }[] = [
  ...["anticipate", "block", "cross-claimer", "dead-ball", "deflector", "far-reach", "far-throw", "footwork", "incisive-pass", "intercept", "jockey", "long-throw", "pinged-pass", "rush-out", "trickster"].map(key => ({ key, name: key.split("-").map(word => word[0].toUpperCase() + word.slice(1)).join(" ") })),
  { key: "power-shot", name: "Power Shot", aliases: ["powershot"] },
  { key: "long-ball-pass", name: "Long Ball Pass", aliases: ["longballpass"] },
  { key: "aerial-fortress", name: "Aerial Fortress" },
  { key: "press-proven", name: "Press Proven" },
  { key: "bruiser", name: "Bruiser" },
  { key: "tiki-taka", name: "Tiki Taka", aliases: ["tikitaka"] },
  { key: "chip-shot", name: "Chip Shot" },
  { key: "enforcer", name: "Enforcer" },
  { key: "precision-header", name: "Precision Header" },
  { key: "low-driven-shot", name: "Low Driven Shot" },
  { key: "acrobatic", name: "Acrobatic" },
  { key: "gamechanger", name: "Gamechanger", aliases: ["game-changer"] },
  { key: "first-touch", name: "First Touch" },
  { key: "inventive", name: "Inventive" },
  { key: "technical", name: "Technical" },
  { key: "relentless", name: "Relentless" },
  { key: "slide-tackle", name: "Slide Tackle" },
  { key: "finesse-shot", name: "Finesse Shot" },
  { key: "rapid", name: "Rapid" },
  { key: "quick-step", name: "Quick Step" },
  { key: "whipped-pass", name: "Whipped Pass" },
]
const registry = new Map<string, { key: string; name: string }>()
// FutScout presentation translations, not a claim of official EA terminology.
// Proper names (Tiki Taka) remain unchanged; unknown styles keep source text.
export const playStyleNamesPt: Record<string, string> = {
  anticipate: "Antecipação", block: "Bloqueio", "cross-claimer": "Domínio de cruzamentos",
  "dead-ball": "Bola parada", deflector: "Desvio", "far-reach": "Longo alcance",
  "far-throw": "Lançamento longo do goleiro", footwork: "Trabalho de pés",
  "incisive-pass": "Passe incisivo", intercept: "Interceptação", jockey: "Contenção",
  "long-throw": "Lateral longo", "pinged-pass": "Passe forte", "rush-out": "Saída rápida",
  trickster: "Truques", "power-shot": "Chute Potente", "long-ball-pass": "Passe longo",
  "aerial-fortress": "Fortaleza aérea", "press-proven": "Resistência à pressão",
  bruiser: "Força no contato", "tiki-taka": "Tiki Taka", "chip-shot": "Cavadinha",
  enforcer: "Imposição física", "precision-header": "Cabeceio preciso",
  "low-driven-shot": "Chute rasteiro forte", acrobatic: "Acrobático",
  gamechanger: "Decisivo", "first-touch": "Primeiro toque", inventive: "Inventivo",
  technical: "Técnico", relentless: "Incansável", "slide-tackle": "Carrinho",
  "finesse-shot": "Chute colocado", rapid: "Veloz", "quick-step": "Arrancada",
  "whipped-pass": "Cruzamento com efeito",
}
for (const style of styles) {
  for (const alias of [style.key, style.name, ...(style.aliases ?? [])]) {
    registry.set(normalizePlayStyleKey(alias), style)
  }
}

export function getPlayStyleVisual(playStyle: PlayerPlayStyle, locale: Locale = "en"): PlayStyleVisual {
  const key = normalizePlayStyleKey(playStyle.id)
  const entry = registry.get(key) ?? registry.get(normalizePlayStyleKey(playStyle.name))
  const hasPlus = (value: string) => /(?:\+|[\s_-]+plus)\s*$/i.test(value)
  const isPlus = playStyle.level === "plus" || hasPlus(playStyle.id) || hasPlus(playStyle.name)
  return {
    playStyleKey: entry?.key ?? (key || normalizePlayStyleKey(playStyle.name) || "unknown"),
    displayName: (entry && (locale === "pt" ? playStyleNamesPt[entry.key] ?? entry.name : entry.name)) || (playStyle.name.replace(/(?:\+|[\s_-]+plus)\s*$/i, "").trim() || (locale === "pt" ? "PlayStyle não identificado" : "Unidentified PlayStyle")),
    isPlus,
    iconSrc: entry ? getPlayStyleIcon(entry.key, isPlus) : null,
  }
}
