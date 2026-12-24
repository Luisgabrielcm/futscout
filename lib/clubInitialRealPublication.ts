import {competitionIdentityByRef} from './clubCompetitionIdentity'
import type {CompetitionPlan} from './clubCompetitionPublication'

/** Explicit first-publication capability; not a generic null-baseline refresh. */
export function assertInitialRealPublication(plan:CompetitionPlan, previous:string|null, revision:number, dependentCount:number) {
  const binding=competitionIdentityByRef(plan.identityBinding)
  const local=binding && 'newLocalLeague' in binding ? binding.newLocalLeague : null
  if (previous!==null || revision!==0 || dependentCount!==0 || plan.season!==2026 ||
      ![71,172,262,296].includes(plan.providerLeagueId) || !binding || !local ||
      local.id!==plan.leagueId || local.id!==`real-competition-api-football-${plan.providerLeagueId}` ||
      local.country!==plan.leagueCountry) throw Error('CLUB_INITIAL_REAL_PUBLICATION_NOT_ADMITTED')
  return binding
}
