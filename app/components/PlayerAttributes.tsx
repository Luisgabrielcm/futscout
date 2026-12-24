import { t, type Locale } from "../../lib/i18n"

import type { PlayerAttributes as PlayerAttributesType } from "../../types/player"
import { profileScoreTier } from "../../lib/profileRating"
import ProfileRatingScale from "./ProfileRatingScale"

type PlayerAttributesProps = {
  title?: string
  locale?: Locale
  attributes: { [Group in keyof PlayerAttributesType]?: Partial<Record<keyof PlayerAttributesType[Group], number | null>> | null } | null
}

export default function PlayerAttributes({ locale = "pt",
  attributes,
  title,
}: PlayerAttributesProps) {
  const attributeGroups = [
    {
      label: t(locale, "Ritmo"),
      value: attributes?.pace?.overall,
      subAttributes: [
        {
          label: t(locale, "Aceleração"),
          value: attributes?.pace?.acceleration,
        },
        {
          label: t(locale, "Velocidade"),
          value: attributes?.pace?.sprintSpeed,
        },
      ],
    },

    {
      label: t(locale, "Finalização"),
      value: attributes?.shooting?.overall,
      subAttributes: [
        {
          label: t(locale, "Posicionamento"),
          value: attributes?.shooting?.positioning,
        },
        {
          label: t(locale, "Finishing"),
          value: attributes?.shooting?.finishing,
        },
        {
          label: t(locale, "Força do chute"),
          value: attributes?.shooting?.shotPower,
        },
        {
          label: t(locale, "Chutes de longe"),
          value: attributes?.shooting?.longShots,
        },
        {
          label: t(locale, "Voleios"),
          value: attributes?.shooting?.volleys,
        },
        {
          label: t(locale, "Pênaltis"),
          value: attributes?.shooting?.penalties,
        },
      ],
    },

    {
      label: t(locale, "Passe"),
      value: attributes?.passing?.overall,
      subAttributes: [
        {
          label: t(locale, "Visão"),
          value: attributes?.passing?.vision,
        },
        {
          label: t(locale, "Cruzamento"),
          value: attributes?.passing?.crossing,
        },
        {
          label: t(locale, "Falta"),
          value: attributes?.passing?.freeKickAccuracy,
        },
        {
          label: t(locale, "Passe curto"),
          value: attributes?.passing?.shortPassing,
        },
        {
          label: t(locale, "Passe longo"),
          value: attributes?.passing?.longPassing,
        },
        {
          label: t(locale, "Curva"),
          value: attributes?.passing?.curve,
        },
      ],
    },

    {
      label: t(locale, "Drible"),
      value: attributes?.dribbling?.overall,
      subAttributes: [
        {
          label: t(locale, "Agilidade"),
          value: attributes?.dribbling?.agility,
        },
        {
          label: t(locale, "Equilíbrio"),
          value: attributes?.dribbling?.balance,
        },
        {
          label: t(locale, "Reações"),
          value: attributes?.dribbling?.reactions,
        },
        {
          label: t(locale, "Controle de bola"),
          value: attributes?.dribbling?.ballControl,
        },
        {
          label: t(locale, "Drible"),
          value: attributes?.dribbling?.dribbling,
        },
        {
          label: t(locale, "Compostura"),
          value: attributes?.dribbling?.composure,
        },
      ],
    },

    {
      label: t(locale, "Defesa"),
      value: attributes?.defending?.overall,
      subAttributes: [
        {
          label: t(locale, "Interceptações"),
          value: attributes?.defending?.interceptions,
        },
        {
          label: t(locale, "Cabeceio"),
          value: attributes?.defending?.headingAccuracy,
        },
        {
          label: t(locale, "Consciência defensiva"),
          value: attributes?.defending?.defensiveAwareness,
        },
        {
          label: t(locale, "Desarme em pé"),
          value: attributes?.defending?.standingTackle,
        },
        {
          label: t(locale, "Carrinho"),
          value: attributes?.defending?.slidingTackle,
        },
      ],
    },

    {
      label: t(locale, "Físico"),
      value: attributes?.physical?.overall,
      subAttributes: [
        {
          label: t(locale, "Impulsão"),
          value: attributes?.physical?.jumping,
        },
        {
          label: t(locale, "Resistência"),
          value: attributes?.physical?.stamina,
        },
        {
          label: t(locale, "Força"),
          value: attributes?.physical?.strength,
        },
        {
          label: t(locale, "Agressividade"),
          value: attributes?.physical?.aggression,
        },
      ],
    },
  ]

  const isValue = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 99
  const score = (value: number | null | undefined) =>
    <strong className={`profileScore ${isValue(value) ? profileScoreTier(value) : ""}`}>{isValue(value) ? value : "—"}</strong>
  const groups = attributeGroups.map(group => ({ ...group, subAttributes: group.subAttributes.filter(attribute => isValue(attribute.value)) }))
    .filter(group => isValue(group.value) || group.subAttributes.length > 0)
  return <section className="playerAttributes gameAttributes">
    <div className="gameAttributesHeading">
      <h2>{title ?? t(locale, "Atributos")}</h2>
      <ProfileRatingScale locale={locale} />
    </div>
    {groups.some(group => isValue(group.value)) && <dl className="gameAttributesSummary">
      {groups.filter(group => isValue(group.value)).map(group => <div key={group.label}><dt>{group.label}</dt><dd>{score(group.value)}</dd></div>)}
    </dl>}
    {groups.some(group => group.subAttributes.length > 0) && <div className="gameAttributeGroups">
      {[groups.slice(0, 2), groups.slice(2, 4), groups.slice(4)].map(column => column.filter(group => group.subAttributes.length > 0)).filter(column => column.length > 0).map(column =>
        <div key={column[0].label}>{column.map(group => <section key={group.label}>
          <h3>{group.label}</h3>
          <dl className="gameAttributeRows">{group.subAttributes.map(attribute =>
            <div key={attribute.label}><dt>{attribute.label}</dt><dd>{score(attribute.value)}</dd></div>)}</dl>
        </section>)}</div>
      )}
    </div>}
  </section>
}
