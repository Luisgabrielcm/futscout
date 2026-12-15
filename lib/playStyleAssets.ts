import type { PlayerPlayStyle } from "../types/player"
import type { Locale } from "./i18n/config"
import { getVisualAssetSrc } from "./visualAssets"

// Central registry for original FutScout artwork. No URL derivation from providers.
export type PlayStyleArtwork = Readonly<Record<string, { normal?: string; plus?: string }>>

// Original FutScout glyphs. These are conceptual symbols, not EA artwork.
export const playStyleArtwork: PlayStyleArtwork = {
  "anticipate": { normal: "/playstyles/futscout/anticipate.svg", plus: "/playstyles/futscout/anticipate.svg" },
  "block": { normal: "/playstyles/futscout/block.svg", plus: "/playstyles/futscout/block.svg" },
  "cross-claimer": { normal: "/playstyles/futscout/cross-claimer.svg", plus: "/playstyles/futscout/cross-claimer.svg" },
  "dead-ball": { normal: "/playstyles/futscout/dead-ball.svg", plus: "/playstyles/futscout/dead-ball.svg" },
  "deflector": { normal: "/playstyles/futscout/deflector.svg", plus: "/playstyles/futscout/deflector.svg" },
  "far-reach": { normal: "/playstyles/futscout/far-reach.svg", plus: "/playstyles/futscout/far-reach.svg" },
  "far-throw": { normal: "/playstyles/futscout/far-throw.svg", plus: "/playstyles/futscout/far-throw.svg" },
  "footwork": { normal: "/playstyles/futscout/footwork.svg", plus: "/playstyles/futscout/footwork.svg" },
  "incisive-pass": { normal: "/playstyles/futscout/incisive-pass.svg", plus: "/playstyles/futscout/incisive-pass.svg" },
  "intercept": { normal: "/playstyles/futscout/intercept.svg", plus: "/playstyles/futscout/intercept.svg" },
  "jockey": { normal: "/playstyles/futscout/jockey.svg", plus: "/playstyles/futscout/jockey.svg" },
  "long-throw": { normal: "/playstyles/futscout/long-throw.svg", plus: "/playstyles/futscout/long-throw.svg" },
  "pinged-pass": { normal: "/playstyles/futscout/pinged-pass.svg", plus: "/playstyles/futscout/pinged-pass.svg" },
  "rush-out": { normal: "/playstyles/futscout/rush-out.svg", plus: "/playstyles/futscout/rush-out.svg" },
  "trickster": { normal: "/playstyles/futscout/trickster.svg", plus: "/playstyles/futscout/trickster.svg" },
  "power-shot": { normal: "/playstyles/futscout/power-shot.svg", plus: "/playstyles/futscout/power-shot.svg" },
  "long-ball-pass": { normal: "/playstyles/futscout/long-ball-pass.svg", plus: "/playstyles/futscout/long-ball-pass.svg" },
  "aerial-fortress": { normal: "/playstyles/futscout/aerial-fortress.svg", plus: "/playstyles/futscout/aerial-fortress.svg" },
  "press-proven": { normal: "/playstyles/futscout/press-proven.svg", plus: "/playstyles/futscout/press-proven.svg" },
  "bruiser": { normal: "/playstyles/futscout/bruiser.svg", plus: "/playstyles/futscout/bruiser.svg" },
  "tiki-taka": { normal: "/playstyles/futscout/tiki-taka.svg", plus: "/playstyles/futscout/tiki-taka.svg" },
  "chip-shot": { normal: "/playstyles/futscout/chip-shot.svg", plus: "/playstyles/futscout/chip-shot.svg" },
  "enforcer": { normal: "/playstyles/futscout/enforcer.svg", plus: "/playstyles/futscout/enforcer.svg" },
  "precision-header": { normal: "/playstyles/futscout/precision-header.svg", plus: "/playstyles/futscout/precision-header.svg" },
  "low-driven-shot": { normal: "/playstyles/futscout/low-driven-shot.svg", plus: "/playstyles/futscout/low-driven-shot.svg" },
  "acrobatic": { normal: "/playstyles/futscout/acrobatic.svg", plus: "/playstyles/futscout/acrobatic.svg" },
  "gamechanger": { normal: "/playstyles/futscout/gamechanger.svg", plus: "/playstyles/futscout/gamechanger.svg" },
  "first-touch": { normal: "/playstyles/futscout/first-touch.svg", plus: "/playstyles/futscout/first-touch.svg" },
  "inventive": { normal: "/playstyles/futscout/inventive.svg", plus: "/playstyles/futscout/inventive.svg" },
  "technical": { normal: "/playstyles/futscout/technical.svg", plus: "/playstyles/futscout/technical.svg" },
  "relentless": { normal: "/playstyles/futscout/relentless.svg", plus: "/playstyles/futscout/relentless.svg" },
  "slide-tackle": { normal: "/playstyles/futscout/slide-tackle.svg", plus: "/playstyles/futscout/slide-tackle.svg" },
  "finesse-shot": { normal: "/playstyles/futscout/finesse-shot.svg", plus: "/playstyles/futscout/finesse-shot.svg" },
  "rapid": { normal: "/playstyles/futscout/rapid.svg", plus: "/playstyles/futscout/rapid.svg" },
  "quick-step": { normal: "/playstyles/futscout/quick-step.svg", plus: "/playstyles/futscout/quick-step.svg" },
  "whipped-pass": { normal: "/playstyles/futscout/whipped-pass.svg", plus: "/playstyles/futscout/whipped-pass.svg" },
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
// synthesized or substituted for these original FutScout glyphs.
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
