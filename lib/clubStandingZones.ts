/** Only the published source's explicit standings description can mark a zone. */
export type StandingZone = "champions" | "europa" | "conference" | "relegation" |
  "promotion" | "promotion-playoff" | "relegation-playoff" | "libertadores" | "sudamericana" | "continental"

export function standingZone(description?: string): StandingZone | null {
  if (!description) return null
  const value = description.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const playoff = /play\s*-?\s*offs?|repechage|repescagem/i.test(value)
  if (/^(?:Relegation|Rebaixamento|Descenso)(?:\s|$|-)/i.test(value)) return playoff ? "relegation-playoff" : "relegation"
  if (!/^(?:Promotion|Qualification|Promocao|Acesso|Ascenso|Classificacao)\s*-\s*/i.test(value)) return null
  const competition = value.replace(/^(?:Promotion|Qualification|Promocao|Acesso|Ascenso|Classificacao)\s*-\s*(?:UEFA\s*)?/i, "")
  if (/^(?:Europa )?Conference League\b/i.test(competition)) return "conference"
  if (/^Europa League\b/i.test(competition)) return "europa"
  if (/^Champions League\b/i.test(competition)) return "champions"
  if (/^(?:CONMEBOL\s+)?(?:Copa\s+)?Libertadores\b/i.test(competition)) return "libertadores"
  if (/^(?:CONMEBOL\s+)?(?:Copa\s+)?(?:Sudamericana|Sul-Americana)\b/i.test(competition)) return "sudamericana"
  if (/^(?:AFC|CAF|CONCACAF|OFC)\b/i.test(competition)) return "continental"
  if (/^(?:Promotion|Promocao|Acesso|Ascenso)\s*-/i.test(value)) return playoff ? "promotion-playoff" : "promotion"
  return null
}

/** Stages come only from the source description, never from a rank or another league's rules. */
export function standingZoneStage(description: string | undefined, locale: 'pt' | 'en') {
  const stage = description?.match(/\(([^)]+)\)/)?.[1] ?? ''
  if (/play\s*-?\s*offs?/i.test(stage)) return 'Playoffs'
  if (/qualif|prelim/i.test(stage)) return locale === 'pt' ? 'Fase preliminar' : 'Qualifying stage'
  if (/league (?:phase|stage)/i.test(stage)) return locale === 'pt' ? 'Fase de liga' : 'League phase'
  if (/group stage/i.test(stage)) return locale === 'pt' ? 'Fase de grupos' : 'Group stage'
  return null
}
