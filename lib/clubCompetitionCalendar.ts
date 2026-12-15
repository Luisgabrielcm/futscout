/** Reviewed competition format; not inferred for other leagues or seasons. */
export function assertLaLiga2026Calendar(bindingId: string | undefined, input: {
  groupSizes: number[]; matches: readonly { homeId: number; awayId: number }[];
  standingsPlayed: number; completed: number;
}) {
  if (bindingId !== "api-football-140-2026-real-v1") return
  const pairs = new Set(input.matches.map(row => `${row.homeId}:${row.awayId}`))
  if (input.groupSizes.length !== 1 || input.groupSizes[0] !== 20 || input.matches.length !== 380 || pairs.size !== 380)
    throw Error("COMPETITION_COMPLETE_CALENDAR_REQUIRED")
  // A postponed/scheduled match remains in the calendar; only explicit completed statuses count.
  if (input.standingsPlayed !== input.completed * 2) throw Error("COMPETITION_STANDINGS_FIXTURES_NOT_COHERENT")
}
