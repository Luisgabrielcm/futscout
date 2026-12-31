import type { Locale } from "./config"

const messages = {
  organization: ["Escalação FutScout", "FutScout XI"],
  xiMarker: ["XI FutScout", "FutScout XI"],
  xiUnavailable: ["XI completo indisponível", "Full XI unavailable"],
  xiPartial: ["Cobertura compatível: {count}/11. Não deslocamos jogadores para posições incompatíveis. Consulte o elenco completo abaixo do campo.", "Compatible coverage: {count}/11. Players are never assigned incompatible positions. See the full squad below the pitch."],
  xiMethodTitle: ["Como escolhemos este XI", "How this XI is selected"],
  xiMethod: ["Comparamos 4-3-3, 4-2-3-1, 4-4-2, 3-4-3 e 3-5-2: primeiro exigimos 11 encaixes válidos e um goleiro; depois priorizamos posições principais e a soma do OVR EA. Secundárias cadastradas são aceitas. Empates seguem nome/ID e a ordem das formações. Só exibimos um XI completo. Potencial e valor não influenciam a seleção.", "We compare 4-3-3, 4-2-3-1, 4-4-2, 3-4-3 and 3-5-2: first require 11 compatible assignments and one goalkeeper, then maximize primary-position matches and total EA OVR. Registered secondary positions are accepted. Ties follow name/ID and formation order. Only a complete XI is shown. Potential and value do not influence selection."],
  panelMethod: ["Todo o elenco, incluindo o XI FutScout. Agrupado pela posição principal.", "The entire squad, including the FutScout XI. Grouped by primary position."],
  fullbacks: ["Laterais", "Fullbacks"], centrebacks: ["Zagueiros", "Centre-backs"], holding: ["Volantes", "Defensive midfielders"],
  wingers: ["Pontas", "Wingers"], forwards: ["Atacantes", "Forwards"], otherPositions: ["Outras posições", "Other positions"],
  attack: ["Ataque", "Attack"], midfield: ["Meio-campo", "Midfield"], defence: ["Defesa", "Defence"], keepers: ["Goleiros", "Goalkeepers"],
  options: ["Opções de elenco", "Squad options"], noOptions: ["Todos os jogadores disponíveis estão no campo visual.", "All available players appear on the visual pitch."],
  noSector: ["Sem jogadores cadastrados", "No registered players"],
  information: ["Informações do clube", "Club information"], name: ["Nome", "Name"], league: ["Liga", "League"], country: ["País", "Country"],
  allSquad: ["Explorar elenco completo", "Explore full squad"], methodology: ["Como o rating é calculado", "How the rating is calculated"],
  registeredFrom: ["Jogadores cadastrados: {country}", "Registered players from {country}"],
  previewLabel: ["VISÃO DO ELENCO", "SQUAD VIEW"],
  overview: ["Visão geral", "Overview"], squad: ["Elenco", "Squad"], standings: ["Classificação", "Standings"],
  fixtures: ["Calendário", "Fixtures"], transfers: ["Transferências", "Transfers"], trophies: ["Títulos", "Titles"], history: ["História", "History"],
  soon: ["Em breve — dados ainda não disponíveis.", "Coming soon — data not yet available."],
  rating: ["Rating FutScout", "FutScout rating"],
  method: ["Média do OVR EA dos jogadores de campo cadastrados, sem inferir titulares. Goleiros separados. Cada média exige ao menos um jogador com OVR válido na categoria; sem dados, fica indisponível. Não é um rating oficial da EA. Elencos incompletos podem afetar a comparação.", "Mean EA OVR of registered outfield players, without inferring starters. Goalkeepers are separate. Each average requires at least one player with valid OVR in its category; without data, it is unavailable. Not an official EA club rating. Incomplete squads may affect comparisons."],
  coverage: ["Jogadores com OVR válido", "Players with valid OVR"],
  allPlayers: ["Todos os jogadores", "All players"],
  nationalityCoverage: ["A cobertura considera as nacionalidades documentadas no catálogo; segundas nacionalidades ainda não possuem cobertura verificada.", "Coverage uses nationalities documented in the catalogue; second nationalities do not yet have verified coverage."],
  positions: ["Elenco por posição", "Squad by position"],
  notLineup: ["Todos os jogadores cadastrados, agrupados pela posição principal. Não é uma escalação, formação ou indicação de titulares/reservas.", "All registered players, grouped by primary position. This is not a lineup, formation or designation of starters/substitutes."],
  best: ["Melhor time · Rating FutScout", "Best team · FutScout rating"],
  "name-asc": ["Nome A–Z", "Name A–Z"], "name-desc": ["Nome Z–A", "Name Z–A"],
  "overall-desc": ["OVR EA ↓", "EA OVR ↓"], "potential-desc": ["Potencial ↓", "Potential ↓"],
  "age-asc": ["Mais jovens", "Youngest"], "position-asc": ["Posição A–Z", "Position A–Z"], "value-desc": ["Valor de mercado ↓", "Market value ↓"],
  sort: ["Ordenação", "Sort by"], countries: ["Países / nacionalidades", "Countries / nationalities"],
  registered: ["Jogadores cadastrados", "Registered players"], notCallup: ["Agrupamento por nacionalidade no FutScout. Não representa uma convocação oficial nem elegibilidade internacional.", "Grouped by nationality in FutScout. This is not an official squad call-up or international eligibility statement."],
  potential: ["Potencial", "Potential"], age: ["Idade", "Age"], form: ["Forma", "Form"], value: ["Valor de mercado", "Market value"],
  minimumOverall: ["Explorar jogadores com este OVR EA mínimo", "Explore players with this minimum EA OVR"],
  exploreOverall: ["Explorar OVR EA ≥", "Explore EA OVR ≥"],
  minimumPotential: ["Explorar jogadores com este potencial mínimo", "Explore players with this minimum potential"],
  empty: ["Nenhum jogador encontrado.", "No players found."],
  missing: ["Dados não disponíveis", "Data unavailable"],
} as const
export type ClubMessage = keyof typeof messages
export function clubText(locale: Locale, key: ClubMessage) { return messages[key][locale === "pt" ? 0 : 1] }
export function clubResultsCount(locale: Locale, count: number) {
  const label = locale === 'pt' ? (count === 1 ? 'clube encontrado' : 'clubes encontrados') : (count === 1 ? 'club found' : 'clubs found')
  return `${count} ${label}`
}
export const CLUB_TABS = ["overview", "squad", "standings", "fixtures", "trophies", "history"] as const
export const SQUAD_SORTS = ["overall-desc", "potential-desc", "age-asc", "name-asc", "position-asc", "value-desc"] as const

/** Removed and unknown legacy tabs reopen the overview without a soft error. */
export function resolveClubTab(value: unknown) {
  const tab=Array.isArray(value)?value[0]:value
  return CLUB_TABS.find(item=>item===tab)??"overview"
}
