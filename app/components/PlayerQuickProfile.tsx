import { t, type Locale } from "../../lib/i18n"
import { displayFoot } from "../../lib/i18n/presentation"
import type { Player } from "../../types/player"

export default function PlayerQuickProfile({ locale = "pt", player }: { locale?: Locale; player: Player }) {
  const values = [
    [locale === "pt" ? "Idade" : "Age", player.age == null ? "—" : t(locale, "ageYears", { age: player.age })],
    [locale === "pt" ? "Altura" : "Height", player.height == null ? "—" : `${player.height} cm`],
    [locale === "pt" ? "Pé preferido" : "Preferred foot", player.preferredFoot ? displayFoot(player.preferredFoot, locale) : "—"],
    [locale === "pt" ? "Fintas" : "Skill moves", player.skillMoves == null ? "—" : `${player.skillMoves}/5`],
    [locale === "pt" ? "Perna ruim" : "Weak foot", player.weakFootAbility == null ? "—" : `${player.weakFootAbility}/5`],
  ]
  return <dl className="gameProfileFacts">{values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
}
