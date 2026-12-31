import type { Locale } from '../../lib/i18n'
import { nationalityKey, type PlayerNationalityContext } from '../../lib/connectedNavigation'
import CountryFlag from './CountryFlag'

export default function PlayerNationalityFlags({ locale, primary, confirmedAdditional = [], additionalSources = {}, context }: {
  locale: Locale; primary: string | null; confirmedAdditional?: readonly string[]; additionalSources?: Readonly<Record<string, string>>; context: PlayerNationalityContext
}) {
  const unique = new Map<string, string>()
  for (const country of [primary, ...confirmedAdditional]) {
    const key = nationalityKey(country)
    if (key && country && !unique.has(key)) unique.set(key, country)
  }
  if (!unique.size) return null
  return <div className="playerHeaderNationalities">{[...unique].map(([key, country]) =>
    <CountryFlag key={key} locale={locale} country={country} game={context === 'GAME'} flagOnly navigation={context}
      evidenceSource={additionalSources[country]} />)}</div>
}
