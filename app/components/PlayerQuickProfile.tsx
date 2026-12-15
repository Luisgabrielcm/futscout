import { accelerate1199 } from '../../lib/accelerate1199'
import { t, type Locale } from "../../lib/i18n"
import { displayFoot } from "../../lib/i18n/presentation"
import type { Player } from "../../types/player"
import { bodyType1199 } from '../../lib/bodyTypes1199'
import { profileBirthDate } from '../../lib/nativeFc27Profile'

export default function PlayerQuickProfile({ locale = "pt", player }: { locale?: Locale; player: Player }) {
  const native = player.transferContext === 'REAL' ? null : player.nativeGameProfile
  const body = bodyType1199(native, locale)
  const accelerate = accelerate1199(native)
  const values = [
    [locale === "pt" ? "Idade" : "Age", player.age == null ? "—" : t(locale, "ageYears", { age: player.age })],
    [locale === "pt" ? "Altura" : "Height", player.height == null ? "—" : `${player.height} cm`],
    [locale === "pt" ? "Pé preferido" : "Preferred foot", player.preferredFoot ? displayFoot(player.preferredFoot, locale) : "—"],
    [locale === "pt" ? "Fintas" : "Skill moves", player.skillMoves == null ? "—" : `${player.skillMoves}/5`],
    [locale === "pt" ? "Perna ruim" : "Weak foot", player.weakFootAbility == null ? "—" : `${player.weakFootAbility}/5`],
    [locale === 'pt' ? 'Nascimento' : 'Date of birth', profileBirthDate(player.dateOfBirth, locale) ?? '—'],
    ...(native ? [
      [locale === 'pt' ? 'Tipo físico' : 'Body type', body?.label ?? '—'],
      [locale === 'pt' ? 'AcceleRATE (calculado)' : 'AcceleRATE (calculated)', accelerate?.kind ?? '—'],
      [locale === 'pt' ? 'Peso' : 'Weight', `${native.weightKg} kg`],
      [locale === 'pt' ? 'Reputação internacional' : 'International reputation', `${native.internationalReputation}/5`],
    ] : []),
  ]
  return <><dl className="gameProfileFacts">{values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>{native && <small className="nativeProfileSource">FC27 · {locale === 'pt' ? 'elenco' : 'roster'} 1199{body && <> · {locale === 'pt' ? 'tipo físico: código EA interpretado por dicionário validado' : 'body type: EA code interpreted using a validated dictionary'}</>}</small>}{accelerate && <small className="nativeProfileSource">{locale === 'pt' ? 'AcceleRATE calculado pelo FutScout com atributos do elenco 1199 e regras publicadas consensuais; não é uma leitura nativa do jogo.' : 'AcceleRATE calculated by FutScout using roster 1199 attributes and consensus published rules; not a native game reading.'}</small>}</>
}
