import "server-only"
import identities from "./data/clubCompetitionIdentities.json"
import { catalogueClubNameAliases,catalogueClubNameAliasEntries } from "./sharedCatalogueVisuals"
import {searchRelevance} from './searchNormalization'

export const normalizeClubSearch = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ")

// These are already-bound identities, not name-based matches. Only aliases are
// reused across contexts; clubService still intersects with the eligible roster.
// Keep the documentary registry on the server, outside client bundles/DTOs.
const aliases = identities.flatMap(competition => competition.members.flatMap(club =>
  "providerName" in club && typeof club.providerName === "string" && club.providerName.trim() ? [{ id: club.clubId, name: normalizeClubSearch(club.providerName) }] : []))
export function catalogueClubSearchAliases(search: string): string[] {
  const term = normalizeClubSearch(search)
  if (!term) return []
  return [...new Set([...catalogueClubNameAliases(term), ...aliases.filter(alias => searchRelevance(alias.name,term)>0).map(alias => alias.id)])]
}
export const catalogueClubAliasEntries=()=>[...aliases.map(row=>({...row})),...catalogueClubNameAliasEntries()]
