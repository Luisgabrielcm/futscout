import { competitionHash } from "./clubCompetitionIntegrity"
import { validateClubSeasonPlan, type ClubSeasonPlan } from "./clubRealSeason"
import type { CompetitionPlan } from "./clubCompetitionPublication"

export type DependentRefresh = { previous: ClubSeasonPlan; next: ClubSeasonPlan; revision: number }

export function validateDependentRefresh(rows: readonly DependentRefresh[], previousId: string, next: CompetitionPlan) {
  const seen = new Set<string>()
  for (const row of rows) {
    validateClubSeasonPlan(row.previous)
    validateClubSeasonPlan(row.next)
    const club = row.next.club
    if (seen.has(club.id) || !Number.isSafeInteger(row.revision) || row.revision < 1 ||
        row.previous.primaryPublicationId !== previousId || row.next.primaryPublicationId !== "cp-" + next.contentHash ||
        row.previous.season !== next.season || row.next.season !== next.season ||
        competitionHash(row.previous.club) !== competitionHash(club) ||
        !next.clubs.some(c => c.id === club.id && c.apiFootballId === club.apiFootballId)) {
      throw Error("COMPETITION_DEPENDENT_REFRESH_SCOPE_CHANGED")
    }
    for (const snapshot of row.previous.snapshots) {
      const replacement = row.next.snapshots.find(s => s.providerLeagueId === snapshot.providerLeagueId)
      if (!replacement) throw Error("COMPETITION_DEPENDENT_SNAPSHOT_REMOVED")
      const fixtures = new Set(replacement.payload.fixtures.map(f => (f as { fixture: { id: number } }).fixture.id))
      if (snapshot.payload.fixtures.some(f => !fixtures.has((f as { fixture: { id: number } }).fixture.id))) {
        throw Error("COMPETITION_DEPENDENT_FIXTURE_REMOVED")
      }
    }
    seen.add(club.id)
  }
}

