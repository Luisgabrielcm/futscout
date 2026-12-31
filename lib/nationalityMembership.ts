import { nationalityKey } from './connectedNavigation'

export const nationalityCountryProjectionKind = 'countries:list:v3'

export type NationalityMember = { id: string; nationality: string | null }
export type NationalityMembership = { slug: string; name: string; nationalities: string[]; playerIds: string[]; total: number }

// Existing native nation-ID crosswalk: 107=CG, 110=CD (nativeNationalityFlag.ts).
// A bare label or represented team never establishes this identity.
// Call only after authenticating the selected Game row's person identity.
export function gameNationalityLabel(name: string | null | undefined, nationEaId?: number, edition?: string) {
  return edition === 'FC27' && name === 'Congo' && nationEaId === 107 ? 'Republic of the Congo' : name
}

// Additional inputs must already have passed identity, provenance and context
// validation. A national-team appearance is never an input to this function.
export function nationalityMemberships(primary: readonly NationalityMember[], additional: readonly NationalityMember[] = []) {
  const eligible = new Set(primary.map(row => row.id))
  const countries = new Map<string, { name: string; names: Set<string>; ids: Set<string> }>()
  for (const row of [...primary, ...additional]) {
    const slug = nationalityKey(row.nationality)
    if (!slug || !eligible.has(row.id) || !row.nationality) continue
    const country = countries.get(slug) ?? { name: row.nationality, names: new Set<string>(), ids: new Set<string>() }
    country.names.add(row.nationality)
    country.ids.add(row.id)
    countries.set(slug, country)
  }
  return [...countries].sort(([a], [b]) => a.localeCompare(b)).map(([slug, row]): NationalityMembership => ({
    slug, name: row.name, nationalities: [...row.names].sort(), playerIds: [...row.ids].sort(), total: row.ids.size,
  }))
}
