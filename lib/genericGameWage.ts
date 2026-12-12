import { createHash } from "node:crypto"
import type { PublishedWage } from "./wagePublication"

export type GenericGameWageBinding = {
  id: string; externalId?: string | null; name: string; position: string
  dateOfBirth: Date | null; officialOverall: number; club: { id?: string } | null
}
export type GenericGameWageRelease = {
  version: "generic-game-wage-v1"; scope: "GAME_ONLY"; asOf: string
  model: "wage-private-catalog-completion-v1"; supplierConsentStatus: "MODEL_B_CONSENT_GAP"
  donorArtifactSha256: string
  rows: { playerId: string; eaId: string; bindingSha256: string; weeklyEur: number
    method: "COMPARABLES" | "BROAD_FALLBACK"; sourceRecordSha256: string }[]
}
const digest = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{64}$/.test(v)
const identifier = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 128
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v)
export function genericGameWageHash(value: unknown): string {
  const canonical = (v: unknown): unknown => {
    if (v === null || typeof v === "string" || typeof v === "boolean") return v
    if (typeof v === "number" && Number.isFinite(v)) return v
    if (Array.isArray(v)) return v.map(canonical)
    if (object(v)) return Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([k, x]) => [k, canonical(x)]))
    throw Error("INVALID_GENERIC_GAME_WAGE_HASH_INPUT")
  }
  return createHash("sha256").update(JSON.stringify(canonical(value))).digest("hex")
}

/** Bind estimates to the exact EA inputs and persisted club used during review. */
export function genericGameWageBindingHash(player: GenericGameWageBinding): string | undefined {
  const birth = player.dateOfBirth?.getTime()
  if (!identifier(player.id) || !player.externalId || !/^\d+$/.test(player.externalId) ||
      !player.name || !player.position || birth === undefined || !Number.isFinite(birth) ||
      !Number.isInteger(player.officialOverall) || player.officialOverall < 1 || player.officialOverall > 99 ||
      (player.club !== null && !identifier(player.club.id))) return undefined
  return genericGameWageHash({ playerId: player.id, eaId: player.externalId, name: player.name,
    position: player.position, dateOfBirth: new Date(birth).toISOString().slice(0, 10), overall: player.officialOverall,
    clubId: player.club?.id ?? null })
}

export function validGenericGameWageRelease(value: unknown): value is GenericGameWageRelease {
  if (!object(value) || value.version !== "generic-game-wage-v1" || value.scope !== "GAME_ONLY" ||
      value.model !== "wage-private-catalog-completion-v1" || value.supplierConsentStatus !== "MODEL_B_CONSENT_GAP" ||
      !digest(value.donorArtifactSha256) || typeof value.asOf !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.asOf) ||
      !Number.isFinite(Date.parse(value.asOf)) || new Date(value.asOf).toISOString().slice(0, 10) !== value.asOf ||
      !Array.isArray(value.rows) || value.rows.length !== 45) return false
  if (!value.rows.every(r => object(r) && identifier(r.playerId) && typeof r.eaId === "string" && /^\d+$/.test(r.eaId) &&
      digest(r.bindingSha256) && digest(r.sourceRecordSha256) && ["COMPARABLES", "BROAD_FALLBACK"].includes(r.method as string) &&
      typeof r.weeklyEur === "number" && Number.isFinite(r.weeklyEur) && r.weeklyEur > 0 && r.weeklyEur <= Number.MAX_SAFE_INTEGER)) return false
  return new Set(value.rows.map(r => r.eaId)).size === 45 && new Set(value.rows.map(r => r.playerId)).size === 45
}

export function genericGameWage(player: GenericGameWageBinding, context: "GAME" | "REAL", release?: GenericGameWageRelease): PublishedWage | undefined {
  if (context !== "GAME" || !release) return undefined
  const row = release.rows.find(r => r.playerId === player.id && r.eaId === player.externalId)
  if (!row || genericGameWageBindingHash(player) !== row.bindingSha256) return undefined
  return { playerId: player.id, weeklyEur: row.weeklyEur, kind: "ESTIMATE", source: "FutScout",
    period: release.asOf, confidence: "LOW", contractVerified: false, simulationOnly: true,
    classification: { taxType: "UNKNOWN", composition: "MIXED_UNCLASSIFIED", method: "FALLBACK" } }
}
