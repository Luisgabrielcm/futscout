import Link from 'next/link'
import { requireLocale } from '../../../lib/i18n/server'
import { localizedMetadata } from '../../../lib/i18n/metadata'
import { GAME_CONFEDERATIONS, gameConfederationHref } from '../../../lib/gameNationalDirectory'
import { confederationText as text } from '../../../lib/i18n/gameConfederations'
import { getGameConfederations } from '../../../services/gameConfederations.server'
import { DirectoryNav } from '../../components/DirectoryCatalog'
import { CountryDirectoryLink } from '../../components/GameConfederations'
type Props = { params: Promise<{ locale: string }> }
export async function generateMetadata({ params }: Props) {
  const locale = requireLocale((await params).locale)
  return localizedMetadata(locale, '/confederacoes', text(locale, 'title'))
}
export default async function ConfederationsPage({ params }: Props) {
  const locale = requireLocale((await params).locale), directory = getGameConfederations()
  return <main className="playersPage directoryPage"><DirectoryNav locale={locale} />
    <header className="playersPageHeader"><span className="sectionEyebrow">Game</span><h1>{text(locale, 'title')}</h1><p>{text(locale, 'notice')}</p></header>
    <CountryDirectoryLink locale={locale} />
    {!directory.available ? <p className="playersEmpty">{text(locale, 'missing')}</p> : <>
      <p>{directory.teams.length} {text(locale, 'teams')} · {directory.teams.reduce((n, t) => n + t.confirmedCount, 0)} {text(locale, 'native')}</p>
      <div className="directoryGrid">{GAME_CONFEDERATIONS.map(confederation => {
        const teams = directory.teams.filter(t => t.confederation === confederation.slug)
        return <Link className="directoryCard" prefetch={false} key={confederation.slug} href={gameConfederationHref(locale, confederation.slug)}>
          <h2>{confederation.name}</h2><p>{teams.length} {text(locale, teams.length === 1 ? 'team' : 'teams')}</p>
          <span>{teams.reduce((n, t) => n + t.confirmedCount, 0)} {text(locale, 'native')}</span>
        </Link>
      })}</div></>}
  </main>
}
