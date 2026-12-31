import Link from "next/link"
import { nationalityHref, type PlayerNationalityContext } from "../../lib/connectedNavigation"
import { officialGameFlag } from '../../lib/officialGameFlags'
import { publishedGameFlag } from '../../lib/sharedCatalogueVisuals'
import { t, type Locale } from "../../lib/i18n"

import { getCountryFlag } from "../../lib/countryFlags"
import { displayNationality } from "../../lib/i18n/countries"
import PlayerImage from "./PlayerImage"
import { footballConfederation } from "../../lib/footballConfederations"
import { clubText } from "../../lib/i18n/clubExperience"

export default function CountryFlag({ locale = "pt", country, verifiedCode, game = false, showConfederation = false, flagOnly = false, navigation, evidenceSource }: { locale?: Locale; country: string | null; verifiedCode?: 'CG'; game?: boolean; showConfederation?: boolean; flagOnly?: boolean; navigation?: PlayerNationalityContext | { href: string | null }; evidenceSource?: string }) {
  const flag = getCountryFlag(verifiedCode ?? country)
  const iconSrc=(game?publishedGameFlag(verifiedCode ?? country):undefined)??flag?.iconSrc??(game?officialGameFlag(verifiedCode ?? country):null)
  const name = displayNationality(country, locale)
  const federation = showConfederation ? footballConfederation(verifiedCode ?? country) : undefined
  const href = typeof navigation === "string" ? nationalityHref(locale, country, navigation, verifiedCode) : navigation?.href
  const sourceLabel = evidenceSource === 'Wikidata' ? `Wikidata (${locale === 'pt' ? 'não oficial' : 'non-official'})` : evidenceSource
  const directoryLabel = typeof navigation === "string" ? `${clubText(locale, 'allPlayers')} · ${name}${sourceLabel ? ` · ${locale === 'pt' ? 'Fonte' : 'Source'}: ${sourceLabel}` : ''}` : undefined
  if (flagOnly && !iconSrc) return null
  const content = <>
    {iconSrc && <PlayerImage locale={locale} src={iconSrc} alt={t(locale, "flagFor", { name })} kind="asset"
      width={24} height={18} className="countryFlag" fallbackClassName="countryFlagUnavailable" fallbackText="" />}
    {!flagOnly && (federation ? `${name} · ${federation}` : name)}
  </>
  return href ? <Link className="playerNationality countryNavigationLink" href={href} title={directoryLabel} aria-label={directoryLabel} prefetch={false}>{content}</Link>
    : <span className="playerNationality">{content}</span>
}
