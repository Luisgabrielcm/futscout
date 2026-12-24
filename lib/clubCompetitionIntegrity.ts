import { createHash } from "node:crypto"

/** Stable across PostgreSQL JSONB key ordering. Never hashes credentials. */
export function competitionCanonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(competitionCanonical).join(",")}]`
  return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${competitionCanonical((value as Record<string, unknown>)[key])}`).join(",")}}`
}
export const competitionHash = (value: unknown) => createHash("sha256").update(competitionCanonical(value)).digest("hex")
export const COMPETITION_MAX_AGE_MS = 48 * 60 * 60 * 1000
export function competitionFresh(fetchedAt: Date, now = new Date()) {
  const age = now.getTime() - fetchedAt.getTime()
  return Number.isFinite(age) && age >= -60_000 && age <= COMPETITION_MAX_AGE_MS
}
