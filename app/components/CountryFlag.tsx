import { officialGameFlag } from '../../lib/officialGameFlags'
import { publishedGameFlag } from '../../lib/sharedCatalogueVisuals'
import { t, type Locale } from "../../lib/i18n"

import { getCountryFlag } from "../../lib/countryFlags"
import { displayNationality } from "../../lib/i18n/countries"
import PlayerImage from "./PlayerImage"
import { footballConfederation } from "../../lib/footballConfederations"

export default function CountryFlag({ locale = "pt", country, verifiedCode, game = false, showConfederation = false }: { locale?: Locale; country: string | null; verifiedCode?: 'CG'; game?: boolean; showConfederation?: boolean }) {
  const flag = getCountryFlag(verifiedCode ?? country)
  const iconSrc=(game?publishedGameFlag(verifiedCode ?? country):undefined)??flag?.iconSrc??(game?officialGameFlag(verifiedCode ?? country):null)
  const name = displayNationality(country, locale)
  const federation = showConfederation ? footballConfederation(verifiedCode ?? country) : undefined
  return <span className="playerNationality">
    {iconSrc && <PlayerImage locale={locale} src={iconSrc} alt={t(locale, "flagFor", { name })} kind="asset"
      width={24} height={18} className="countryFlag" fallbackClassName="countryFlagUnavailable" fallbackText="" />}
    {federation ? `${name} · ${federation}` : name}
  </span>
}
