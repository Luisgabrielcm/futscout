import { t, type Locale } from "../../lib/i18n"
import { profileText } from "../../lib/i18n/playerProfile"
import { profileScoreTier } from "../../lib/profileRating"
import type { PlayerGoalkeeperAttributes as GoalkeeperAttributes } from "../../types/goalkeeperAttributes"
import ProfileRatingScale from "./ProfileRatingScale"

export default function PlayerGoalkeeperAttributes({ locale = "pt", attributes }: {
  locale?: Locale
  attributes?: GoalkeeperAttributes | null
}) {
  const rows = [
    { label: "diving", value: attributes?.diving },
    { label: "handling", value: attributes?.handling },
    { label: "kicking", value: attributes?.kicking },
    { label: "gkPositioning", value: attributes?.positioning },
    { label: "reflexes", value: attributes?.reflexes },
  ] as const
  const available = rows.filter(row => typeof row.value === "number" && Number.isFinite(row.value) && row.value >= 0 && row.value <= 99)

  return <section className="playerAttributes gameAttributes">
    <div className="gameAttributesHeading">
      <h2>{t(locale, "Atributos")}</h2>
      {available.length > 0 && <ProfileRatingScale locale={locale} />}
    </div>
    {available.length > 0 ? <dl className="gameAttributeRows gameGoalkeeperRows">
      {available.map(({ label, value }) => <div key={label}>
        <dt>{profileText(locale, label)}</dt>
        <dd><strong className={`profileScore ${profileScoreTier(value!)}`}>{value}</strong></dd>
      </div>)}
    </dl> : <p>{profileText(locale, "missingGoalkeeper")}</p>}
  </section>
}
