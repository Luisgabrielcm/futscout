import { nativeRunStyle1199 } from '../../lib/nativeRunStyles1199'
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
  const version = native?.rosterVersion ?? '1199'
  const running = nativeRunStyle1199(native, locale)
  const values = [
    [locale === "pt" ? "Idade" : "Age", player.age == null ? "—" : t(locale, "ageYears", { age: player.age })],
    [locale === "pt" ? "Altura" : "Height", player.height == null ? "—" : `${player.height} cm`],
    [locale === "pt" ? "Pé preferido" : "Preferred foot", player.preferredFoot ? displayFoot(player.preferredFoot, locale) : "—"],
    [locale === "pt" ? "Fintas" : "Skill moves", player.skillMoves == null ? "—" : `${player.skillMoves}/5`],
    [locale === "pt" ? "Perna ruim" : "Weak foot", player.weakFootAbility == null ? "—" : `${player.weakFootAbility}/5`],
    [locale === 'pt' ? 'Nascimento' : 'Date of birth', profileBirthDate(player.dateOfBirth, locale) ?? '—'],
    ...(native ? [
      [locale === 'pt' ? 'Tipo físico' : 'Body type', body ? body.label + (body.provenance==='EXTERNAL_PROVISIONAL' ? (locale==='pt'?' · provisório':' · provisional') : '') : '—'],
      [locale === 'pt' ? 'Corrida · lista nativa' : 'Run style · native list', running?.style?.label ?? (locale === 'pt' ? 'Não confirmado' : 'Unconfirmed')],
      ...(running?.cadence ? [[locale === 'pt' ? 'Cadência · escala nativa' : 'Cadence · native scale', running.cadence.scale.toLocaleString(locale === 'pt' ? 'pt-BR' : 'en-US') + '×']] : []),
      [locale === 'pt' ? 'AcceleRATE (calculado)' : 'AcceleRATE (calculated)', accelerate?.kind ?? '—'],
      ...(native.gameShirtName ? [[locale === 'pt' ? 'Nome na camisa' : 'Shirt name', native.gameShirtName]] : []),
      [locale === 'pt' ? 'Peso' : 'Weight', `${native.weightKg} kg`],
      [locale === 'pt' ? 'Reputação internacional' : 'International reputation', `${native.internationalReputation}/5`],
    ] : []),
  ]
  return <><dl className="gameProfileFacts">{values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>{native && <small className="nativeProfileSource">FC27 · {locale === 'pt' ? 'elenco' : 'roster'} {version}{body && <> · {body.provenance==='EXTERNAL_PROVISIONAL' ? (locale==='pt'?'tipo físico: classificação externa provisória; confirmação nativa pendente':'body type: provisional external classification; native confirmation pending') : (locale === 'pt' ? 'tipo físico: código EA interpretado por dicionário validado' : 'body type: EA code interpreted using a validated dictionary')}</>}</small>}{accelerate && <small className="nativeProfileSource">{locale === 'pt' ? `AcceleRATE calculado pelo FutScout com atributos do elenco ${version} e regras documentadas. O resultado não é uma leitura nativa do jogo.` : `AcceleRATE calculated by FutScout using roster ${version} attributes and documented rules. The result is not a native game reading.`}</small>}{body?.provenance==='EXTERNAL_PROVISIONAL' && <small className="nativeProfileSource">{locale==='pt'?'Código nativo':'Native code'}: {body.code} · {locale==='pt'?'Confiança':'Confidence'}: {body.confidence==='LOW'?(locale==='pt'?'baixa':'low'):(locale==='pt'?'moderada':'moderate')}. {locale==='pt'?'Fontes':'Sources'}: {body.sources.map((url,i)=><span key={url}>{i>0?' · ':''}<a href={url} target="_blank" rel="noopener noreferrer">{new URL(url).hostname}</a></span>)}. {locale==='pt'?'Divergências entre fontes e versões permanecem sem resolução.':'Differences between sources and versions remain unresolved.'}</small>}{accelerate?.goalkeeper && <small className="nativeProfileSource">{locale==='pt'?'Goleiros: aplicação da fórmula FutScout; utilização dessas categorias pelo motor do modo Career não confirmada.':'Goalkeepers: FutScout formula applied; use of these categories by the Career Mode engine is unconfirmed.'}</small>}{running && <small className="nativeProfileSource">{locale === 'pt' ? 'Corrida/cadência: associação por ID EA nas listas nativas FC27; seleção final e precedência do motor não confirmadas. Traduções PT pelo FutScout.' : 'Run style/cadence: EA ID association in native FC27 lists; final engine selection and precedence are unconfirmed. Portuguese labels translated by FutScout.'}</small>}</>
}
