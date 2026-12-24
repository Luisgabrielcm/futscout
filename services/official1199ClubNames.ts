import bindings from "../lib/official1199ClubNames.json"
import type { BoundClub, JointTransferPayload } from "../lib/jointTransferContexts"

export const official1199Hash = "1f9c086ea97c48273e78e330ff80eb0cb938cefc6edc94d2baed43f206788864"

/** Import-only exact aliases. No normalization or changes to Club or REAL. */
export function official1199ClubNameMatches(payload: JointTransferPayload, observed: BoundClub,
  actual: { id: string; externalId: string | null; name: string; slug: string | null; league: { id: string } },
  context: string, importer?: "OFFICIAL_SQUADS_1199") {
  const selected = payload.gameClubSnapshot
  if (importer !== "OFFICIAL_SQUADS_1199" || context !== "GAME" || !selected ||
      selected.projectionSelected || selected.snapshot.origin !== "GAME_SQUAD_FILE" ||
      selected.snapshot.gameVersion !== "FC27" || selected.snapshot.platform !== "PC64" ||
      selected.snapshot.rosterVersion !== "1199" || selected.snapshot.contentHash !== official1199Hash ||
      selected.snapshot.id !== "ea-fc27-pc64-main-1199:" + official1199Hash ||
      selected.membership.club?.eaId !== observed.eaId ||
      !selected.nativeClubTeamIds.includes(observed.eaId ?? "")) return false
  return bindings.some(row => row.eaId === observed.eaId && row.eaId === actual.externalId &&
    row.squadName === observed.name && row.registered === actual.name &&
    row.clubId === observed.id && row.clubId === actual.id &&
    row.slug === observed.slug && row.slug === actual.slug &&
    row.leagueId === observed.league?.id && row.leagueId === actual.league.id)
}
