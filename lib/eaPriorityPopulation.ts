export type PriorityCategory='ACTIVE_CLUB'|'ACTIVE_FREE_AGENT'|'ACTIVE_GAME_CLUB_UNAVAILABLE'|'RETIRED'|'CLASSIC'|'LEGEND_ICON'|'GENERIC'|'FICTIONAL'|'CAREER_GENERATED'|'SIMULATION_GAME_ONLY'|'UNKNOWN_IDENTITY'|'IDENTITY_CONFLICT'|'SPECIAL_TEAM_REVIEW'|'ACTIVITY_UNKNOWN'|'WOMEN_DEFERRED'
export type PriorityEvidence={eaId:string;gender:string|null;personCompatible:boolean;personalConflict:boolean;retiredConfirmed:boolean;freeAgentConfirmed:boolean;activeProfessionalConfirmed:boolean;fictionalConfirmed:boolean;generatedConfirmed:boolean;simulationGameOnlyConfirmed?:boolean;genericConfirmed:boolean;legendConfirmed:boolean;ordinaryClub:boolean;nationalTeam:boolean;classic:boolean;specialTeam:boolean;freeAgentContainer:boolean;careerPresent:boolean;licensingPersonReview:boolean}
export function classifyEaPriority(e:PriorityEvidence):{category:PriorityCategory;eligible:boolean;reason:string}{
 const result=(category:PriorityCategory,reason:string,eligible=false)=>({category,reason,eligible})
 if(e.gender==='1')return result('WOMEN_DEFERRED','FUTURE_SCOPE_SOURCE_PRESERVED')
 if(e.gender!=='0')return result('UNKNOWN_IDENTITY','GENDER_NOT_PROVEN')
 if(e.genericConfirmed)return result('GENERIC','EXPLICIT_GENERIC_NAME_AND_SPECIAL_TEAM_CORROBORATION')
 if(e.fictionalConfirmed)return result('FICTIONAL','EXISTING_EXPLICIT_FICTIONAL_EVIDENCE')
 if(e.generatedConfirmed)return result('CAREER_GENERATED','EXPLICIT_GENERATION_TABLE_RECORD')
 if(e.simulationGameOnlyConfirmed)return result('SIMULATION_GAME_ONLY','EXISTING_EXPLICIT_FICTIONAL_GENERATED_OR_SIMULATION_GAME_ONLY_EVIDENCE')
 if(e.personalConflict)return result('IDENTITY_CONFLICT','PERSONAL_DATA_CONFLICT_WITHOUT_APPROVED_EXCEPTION')
 if(e.retiredConfirmed)return result('RETIRED','EXISTING_CONFIRMED_RETIREMENT_NOT_GAME_FLAG')
 if(e.legendConfirmed)return result('LEGEND_ICON','EXPLICIT_LEGEND_OR_ICON_EVIDENCE')
 // A Classic membership alone is not retirement. An ordinary current roster
 // can coexist with a special-team membership for the same EA identity.
 if(e.classic&&!e.ordinaryClub&&!e.nationalTeam)return result('CLASSIC','CLASSIC_ONLY_GAME_POPULATION_NOT_ACTIVE_ROSTER')
 if(e.specialTeam&&!e.ordinaryClub&&!e.nationalTeam)return result('SPECIAL_TEAM_REVIEW','SPECIAL_OR_MARKETING_TEAM_NOT_PERSON_ACTIVITY_EVIDENCE')
 if(!e.personCompatible||e.licensingPersonReview)return result('UNKNOWN_IDENTITY',e.licensingPersonReview?'LICENSING_CONTEXT_DOES_NOT_PROVE_REAL_PERSON':'INSUFFICIENT_COMPATIBLE_PERSONAL_EVIDENCE')
 if(e.ordinaryClub)return result('ACTIVE_CLUB','COMPATIBLE_PERSON_IN_CURRENT_ORDINARY_MALE_COMPETITION',true)
 if(e.freeAgentConfirmed&&(e.careerPresent||e.nationalTeam))return result('ACTIVE_FREE_AGENT','EXISTING_REAL_FREE_AGENT_EVIDENCE_AND_GAME_PRESENCE',true)
 if(e.nationalTeam&&e.careerPresent)return result('ACTIVE_GAME_CLUB_UNAVAILABLE','REAL_PERSON_IN_CURRENT_NATIONAL_ROSTER_AND_CAREER_CLUB_STATUS_UNRESOLVED',true)
 if(e.activeProfessionalConfirmed&&e.careerPresent)return result('ACTIVE_GAME_CLUB_UNAVAILABLE','EXISTING_ACTIVE_PROFESSIONAL_EVIDENCE_AND_CAREER_PRESENCE',true)
 return result('ACTIVITY_UNKNOWN',e.freeAgentContainer?'NG_FA_CONTAINER_IS_NOT_PROOF_OF_REAL_FREE_AGENCY':'NO_ORDINARY_OR_ACTIVE_PROFESSIONAL_GAME_AVAILABILITY_PROOF')
}
