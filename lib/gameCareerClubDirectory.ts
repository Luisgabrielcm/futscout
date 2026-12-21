import leagues1202 from "./fc27CareerLeagues1202.json"
import { REST_OF_WORLD_SLUG, restOfWorldClubIds } from "./restOfWorldGame"

type Snapshot = Parameters<typeof restOfWorldClubIds>[0]

// Career-start league groups from the men's FC27 build 1202 audit.
// Club selection uses EA membership, independently of the domestic Real league.
const scopes = { "FC27:1202": leagues1202 }

export function gameCareerLeagues(snapshot: Snapshot) {
  const key = snapshot && `${snapshot.edition}:${snapshot.version}`
  return key && Object.hasOwn(scopes, key) ? scopes[key as keyof typeof scopes] : []
}

export function gameCareerClubIds(snapshot: Snapshot, league?: string): readonly string[] {
  const leagues = gameCareerLeagues(snapshot)
  const restOfWorld = restOfWorldClubIds(snapshot) ?? []
  if (league === REST_OF_WORLD_SLUG) return restOfWorld
  if (league) return leagues.find(entry => entry.slug === league)?.clubEaIds ?? []
  return [...new Set([...leagues.flatMap(entry => entry.clubEaIds), ...restOfWorld])]
}
