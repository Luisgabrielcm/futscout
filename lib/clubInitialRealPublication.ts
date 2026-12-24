import {nacionalFinalIdentity,nacionalFinalLeague} from './clubDimayorAuthority'
import {competitionIdentityByRef} from './clubCompetitionIdentity'
import {jamshedpurFinalIdentity,jamshedpurFinalLeague} from './clubHistoricalCompetition'
import type {CompetitionPlan} from './clubCompetitionPublication'

/** Explicit first-publication capability; not a generic null-baseline refresh. */
export function assertInitialRealPublication(plan:CompetitionPlan, previous:string|null, revision:number, dependentCount:number) {
  const binding=competitionIdentityByRef(plan.identityBinding)
  const local=binding && 'newLocalLeague' in binding ? binding.newLocalLeague : null
  if (binding?.id===jamshedpurFinalIdentity && binding.leagueId===jamshedpurFinalLeague &&
      plan.leagueId===jamshedpurFinalLeague && plan.providerLeagueId===323 && plan.season===2025 &&
      plan.finality==='VERIFIED_FINAL_V1' && plan.leagueCountry==='India' &&
      previous===null && revision===0 && dependentCount===0) return binding
  if(binding?.id===nacionalFinalIdentity && plan.leagueId===nacionalFinalLeague && plan.providerLeagueId===239 && plan.season===2026 && plan.leagueCountry==='Colombia' && plan.finality==='VERIFIED_FINAL_V1' && plan.standingsAuthority?.kind==='DIMAYOR_239_2026_FINAL_V1' && previous===null && revision===0 && dependentCount===0) return binding
  if (previous!==null || revision!==0 || dependentCount!==0 || plan.season!==2026 ||
      ![71,172,262,296].includes(plan.providerLeagueId) || !binding || !local ||
      local.id!==plan.leagueId || local.id!==`real-competition-api-football-${plan.providerLeagueId}` ||
      local.country!==plan.leagueCountry) throw Error('CLUB_INITIAL_REAL_PUBLICATION_NOT_ADMITTED')
  return binding
}
