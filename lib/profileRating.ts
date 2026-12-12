export function profileScoreTier(score: number) {
  if (score >= 85) return "tierElite"
  if (score >= 75) return "tierGood"
  if (score >= 65) return "tierLimited"
  return "tierWeak"
}

export function profilePositionFamily(position: string) {
  if (position === "GOL") return "goalkeeper"
  if (["LE", "LD", "ZAG", "ADE", "ADD"].includes(position)) return "defense"
  if (["ME", "MD", "MC", "MEI", "VOL"].includes(position)) return "midfield"
  return "attack"
}
