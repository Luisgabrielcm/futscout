import { getCountryFlag } from "./countryFlags"
import { displayPosition } from "./i18n/presentation"
import type { Locale } from "./i18n/config"
import type { RealStatisticView } from "./realStatistics"
import worldCup from "./openFootballNational2026.json"

const matchPositions = {
  G: ["Goleiro", "Goalkeeper"], D: ["Defensor", "Defender"], M: ["Meio-campista", "Midfielder"], F: ["Atacante", "Forward"],
  GK: ["Goleiro", "Goalkeeper"], DF: ["Defensor", "Defender"], MF: ["Meio-campista", "Midfielder"], FW: ["Atacante", "Forward"],
  Goalkeeper: ["Goleiro", "Goalkeeper"], Defender: ["Defensor", "Defender"], Midfielder: ["Meio-campista", "Midfielder"], Attacker: ["Atacante", "Forward"],
} as const

export function realTeamPosition(position: string, locale: Locale) {
  const label = matchPositions[position as keyof typeof matchPositions]
  return label ? label[locale === "pt" ? 0 : 1] : displayPosition(position, locale)
}

// Only provider competitions that identify senior national teams, and verified
// appearances, establish a Real representation. A roster assignment in EA cannot.
const competitions = new Map<number, RegExp>([
  [1, /^(?:fifa )?world cup$/i],
  [4, /^(?:uefa )?(?:euro championship|european championship)$/i],
  [6, /^africa cup of nations$/i],
  [7, /^(?:afc )?asian cup$/i],
  [9, /^copa am[eé]rica$/i],
])

export const seniorNationalCompetitionIds = [...competitions.keys()]

export function observedRealNationalTeams(rows: readonly RealStatisticView[] | undefined) {
  const eligible = (rows ?? []).filter(row => row.observedAt && row.appearances && row.appearances > 0 &&
    row.apiTeamId && getCountryFlag(row.teamName) && competitions.get(row.apiLeagueId ?? 0)?.test(row.competitionName.trim()))
  if (!eligible.length) return []
  // Show the latest documented season, retaining its scope and date on the view.
  const season = Math.max(...eligible.map(row => row.season))
  return [...new Map(eligible.filter(row => row.season === season)
    .sort((a, b) => (a.observedAt ?? "").localeCompare(b.observedAt ?? ""))
    .map(row => [row.apiTeamId!, row] as const)).values()]
}

export function realNationalWorldCup({ id, eaId, dateOfBirth }: { id: string; eaId?: string | null; dateOfBirth?: string | null }) {
  if (!eaId || !dateOfBirth || !Object.hasOwn(worldCup.entries, eaId)) return null
  const entry = worldCup.entries[eaId as keyof typeof worldCup.entries]
  if (entry.playerId !== id || entry.birthDate !== dateOfBirth) return null
  return { ...entry, source: worldCup.source }
}

export function documentedRealNationalRepresentation(player: Parameters<typeof realNationalWorldCup>[0],
  statistics: readonly RealStatisticView[] | undefined) {
  const appearances = observedRealNationalTeams(statistics)
  const cup = realNationalWorldCup(player)
  return cup && (appearances[0]?.season ?? 0) <= 2026 ? { cup, appearances: [] } : { cup: null, appearances }
}
