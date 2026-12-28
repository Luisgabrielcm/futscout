import { gameBrazilianClubGroup, gameCareerLeagues } from "./gameCareerClubDirectory"
import { REST_OF_WORLD_SLUG, restOfWorldClubIds, restOfWorldName } from "./restOfWorldGame"
import type { Locale } from "./i18n"
import type { SelectedEaCatalog } from "./selectedEaCatalog.server"

// Identity rows are reused from the versioned EA league/team membership audit,
// introduced in 0d673c6c83761c71938ca3c1da097d30ded02ae9. Club-only groups
// are navigation categories with their own membership, not domestic leagues.
export const eaLeagueDirectoryEvidence = {
  edition: "FC27",
  version: "1202",
  snapshotId: "1b39c9734014fd54daac0ffd33fa0a73950d2bc2f50f08e2749524fe7914d973",
  sourceSha256: "970513498cafc50334ca33ac6932bb045812c9f0406b01b942ed5c9f82e4fdc1",
} as const

type Snapshot = Pick<SelectedEaCatalog, "edition" | "version" | "snapshotId" | "sourceSha256"> | null

function hasDirectoryEvidence(snapshot: Snapshot): snapshot is NonNullable<Snapshot> {
  return !!snapshot && Object.entries(eaLeagueDirectoryEvidence).every(([key, value]) =>
    snapshot[key as keyof NonNullable<Snapshot>] === value)
}

export function eligibleEaDirectoryLeagues(snapshot: Snapshot) {
  if (!hasDirectoryEvidence(snapshot)) return []
  return gameCareerLeagues(snapshot)
}

export function eligibleEaDirectoryClubGroups(snapshot: Snapshot) {
  if (!hasDirectoryEvidence(snapshot)) return []
  const brazil = gameBrazilianClubGroup(snapshot), rest = restOfWorldClubIds(snapshot)
  return [
    ...(brazil ? [{ id: `ea-club-group-${brazil.slug}`, slug: brazil.slug, name: brazil.name,
      kind: "BRAZIL_CATALOG" as const, clubEaIds: brazil.clubEaIds, assetEntityId: brazil.id }] : []),
    ...(rest ? [{ id: REST_OF_WORLD_SLUG, slug: REST_OF_WORLD_SLUG, name: restOfWorldName("pt"),
      kind: "REST_OF_WORLD" as const, clubEaIds: rest, assetEntityId: REST_OF_WORLD_SLUG }] : []),
  ]
}

export function eaDirectoryClubGroup(snapshot: Snapshot, slug: string) {
  return eligibleEaDirectoryClubGroups(snapshot).find(group => group.slug === slug) ?? null
}

type Group = ReturnType<typeof eligibleEaDirectoryClubGroups>[number]
export function directoryClubGroupText(group: Group, locale: Locale) {
  return {
    name: group.kind === "REST_OF_WORLD" ? restOfWorldName(locale) : group.name,
    label: locale === "pt" ? "Agrupamento de clubes do catálogo EA FC" : "EA FC catalog club group",
    notice: group.kind === "REST_OF_WORLD"
      ? locale === "pt" ? "Agrupamento de clubes do jogo, não uma liga doméstica." : "An in-game club group, not a domestic league."
      : locale === "pt" ? "Clubes presentes no catálogo EA FC; não comprova a liga completa licenciada ou jogável."
        : "Clubs present in the EA FC catalog; this does not establish a fully licensed or playable league.",
  }
}

// Exact local identity plus canonical slug; a renamed/rebound ID is not silently
// adopted. Names, current club membership and Real competitions cannot admit it.
export function eaDirectoryLeagueIdentityWhere(snapshot: Snapshot) {
  return { OR: eligibleEaDirectoryLeagues(snapshot).map(({ id, slug }) => ({ id, slug })) }
}
