import type { Locale } from "./i18n"

export const REST_OF_WORLD_SLUG = "resto-do-mundo"

// Male clubs in EA league group 76, verified against Squads build 1202.
// The group also contains three non-club entries. Tournament groups are separate.
const groups = {
  "FC27:1202": [
    "211", "263", "264", "266", "267", "278", "280", "393", "1598", "1874", "1884",
    "100135", "100325", "101047", "101059", "101100", "110468", "111701", "112372", "112638", "113888",
  ],
} satisfies Record<string, readonly string[]>

export function restOfWorldClubIds(snapshot: { edition: string; version: string } | null) {
  const key = snapshot && `${snapshot.edition}:${snapshot.version}`
  return key && Object.hasOwn(groups, key) ? groups[key as keyof typeof groups] : null
}

export function restOfWorldName(locale: Locale) {
  return locale === "pt" ? "Resto do Mundo" : "Rest of World"
}
