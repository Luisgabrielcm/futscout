import leagues1202 from "./fc27CareerLeagues1202.json"
import { REST_OF_WORLD_SLUG, restOfWorldClubIds } from "./restOfWorldGame"

type Snapshot = Parameters<typeof restOfWorldClubIds>[0]

// Career-start league groups from the men's FC27 build 1202 audit.
// Club selection uses EA membership, independently of the domestic Real league.
const scopes = { "FC27:1202": leagues1202 }

// Brazilian clubs present in FC27 via CONMEBOL or Rest of World.
const brazil1202 = {
  id: "c9c0bb94-d3b0-441a-9fbf-88684a4f1bfc",
  slug: "brasileirao-serie-a",
  name: "Brasileirão Série A",
  clubEaIds: ["383", "517", "567", "568", "569", "598", "1035", "1041", "1043", "1053", "1598", "1629", "111975", "112472"],
}

export function gameBrazilianClubGroup(snapshot: Snapshot) {
  return snapshot?.edition === "FC27" && snapshot.version === "1202" ? brazil1202 : null
}

export function gameCareerLeagues(snapshot: Snapshot) {
  const key = snapshot && `${snapshot.edition}:${snapshot.version}`
  return key && Object.hasOwn(scopes, key) ? scopes[key as keyof typeof scopes] : []
}

export function gameLeagueGroup(snapshot: Snapshot, slug: string) {
  return [...gameCareerLeagues(snapshot), gameBrazilianClubGroup(snapshot)].find(entry => entry?.slug === slug) ?? null
}

export function gameCareerClubIds(snapshot: Snapshot, league?: string): readonly string[] {
  const leagues = gameCareerLeagues(snapshot)
  const restOfWorld = restOfWorldClubIds(snapshot) ?? []
  if (league === REST_OF_WORLD_SLUG) return restOfWorld
  if (league) return leagues.find(entry => entry.slug === league)?.clubEaIds ?? []
  return [...new Set([...leagues.flatMap(entry => entry.clubEaIds), ...restOfWorld])]
}
