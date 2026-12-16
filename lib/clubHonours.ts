/** Reviewed club honours are independent of player trophies and current rosters. */
export type ClubHonourSource = {
  clubId: string
  clubExternalId: string
  sourceUrl: string
  observedAt: string
  documentHash: string
}

export type ClubHonourGroup = {
  competitionKey: string
  competitionName: string
  declaredTotal: number
  editions: readonly string[]
}

export type ClubHonourObservation = ClubHonourSource & {
  groups: readonly ClubHonourGroup[]
}

const editionPattern = /^(?:\d{4}|\d{4}-(?:\d{2}|\d{4}))$/
const sha256Pattern = /^[a-f0-9]{64}$/
const observationTimePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/

/** Fail closed on incomplete or ambiguous institutional lists. No database writes. */
export function prepareClubHonours(
  observation: ClubHonourObservation,
  reviewed: { clubId: string; clubExternalId: string; sourceUrl: string },
) {
  if (!reviewed.clubId || !reviewed.clubExternalId ||
      observation.clubId !== reviewed.clubId || observation.clubExternalId !== reviewed.clubExternalId ||
      observation.sourceUrl !== reviewed.sourceUrl ||
      !observation.sourceUrl.startsWith("https://") ||
      !sha256Pattern.test(observation.documentHash) ||
      !observationTimePattern.test(observation.observedAt) ||
      !Number.isFinite(Date.parse(observation.observedAt))) {
    throw Error("CLUB_HONOUR_SOURCE_UNVERIFIED")
  }

  if (!observation.groups.length) throw Error("CLUB_HONOUR_EDITION_CONFLICT")
  const competitions = new Set<string>()
  const rows: { clubId: string; competitionKey: string; competitionName: string; edition: string; sourceUrl: string; documentHash: string }[] = []
  for (const group of observation.groups) {
    if (!group.competitionKey.trim() || !group.competitionName.trim() || competitions.has(group.competitionKey) ||
        !Number.isSafeInteger(group.declaredTotal) || group.declaredTotal < 1 ||
        group.editions.length !== group.declaredTotal || new Set(group.editions).size !== group.editions.length ||
        group.editions.some(edition => !editionPattern.test(edition))) {
      throw Error("CLUB_HONOUR_EDITION_CONFLICT")
    }
    competitions.add(group.competitionKey)
    for (const edition of group.editions) rows.push({ clubId: observation.clubId,
      competitionKey: group.competitionKey, competitionName: group.competitionName, edition,
      sourceUrl: observation.sourceUrl, documentHash: observation.documentHash })
  }
  return rows.sort((a, b) => a.competitionKey.localeCompare(b.competitionKey) || a.edition.localeCompare(b.edition))
}
