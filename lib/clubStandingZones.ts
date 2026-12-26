/** Only the published source's explicit standings description can mark a zone. */
export type StandingZone = "champions" | "europa" | "conference" | "relegation"

export function standingZone(description?: string): StandingZone | null {
  if (!description) return null
  const value = description.trim()
  if (/^Relegation(?:\s|$|-)/i.test(value)) return "relegation"
  if (!/^(?:Promotion|Qualification)\s*-\s*/i.test(value)) return null
  const competition = value.replace(/^(?:Promotion|Qualification)\s*-\s*(?:UEFA\s*)?/i, "")
  if (/^(?:Europa )?Conference League\b/i.test(competition)) return "conference"
  if (/^Europa League\b/i.test(competition)) return "europa"
  if (/^Champions League\b/i.test(competition)) return "champions"
  return null
}
