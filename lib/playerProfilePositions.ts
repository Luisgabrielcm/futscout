import type { Player, PlayerPosition } from "../types/player"
import { calculatePositionOverall, type CalculatedPosition } from "../utils/calculatePositionOverall"

// EA positions only: do not mix these badges with estimated positional ratings.
export function getPlayerProfilePositions(player: Pick<Player, "position" | "secondaryPosition" | "secondaryPositions">): PlayerPosition[] {
  return [...new Set([
    player.position,
    ...player.secondaryPositions,
    ...(player.secondaryPosition ? [player.secondaryPosition] : []),
  ])]
}

const relatedPositions: Partial<Record<PlayerPosition, readonly CalculatedPosition[]>> = {
  MC: ["MEI", "VOL"], MEI: ["MC", "PE", "PD"], VOL: ["MC", "ZAG"],
  PE: ["PD", "ATA"], PD: ["PE", "ATA"], ATA: ["PE", "PD"],
  LE: ["LD", "VOL"], LD: ["LE", "VOL"], ZAG: ["VOL"],
}

export function getProfilePositionScore(player: Player, position: CalculatedPosition): number {
  const score = calculatePositionOverall(player, position)
  const primary = player.position
  if (primary !== "GOL" && score >= 80 && relatedPositions[primary]?.includes(position)) {
    return Math.min(score, calculatePositionOverall(player, primary) + 1)
  }
  return score
}

export function getBestProfileSecondary(player: Player): CalculatedPosition | undefined {
  const registered = getPlayerProfilePositions(player).slice(1)
  let best: CalculatedPosition | undefined
  let bestScore = -Infinity
  for (const position of registered) {
    if (position === "GOL") continue
    const score = getProfilePositionScore(player, position)
    if (score > bestScore) {
      best = position
      bestScore = score
    }
  }
  return best
}
