import { footballConfederation } from "../../../../lib/footballConfederations"
import Link from "next/link"
import { notFound } from "next/navigation"
import { localizedHref } from "../../../../lib/i18n"
import { clubText, SQUAD_SORTS } from "../../../../lib/i18n/clubExperience"
import { requireLocale } from "../../../../lib/i18n/server"
import { localizedMetadata } from "../../../../lib/i18n/metadata"
import { countryName, countryCatalogQuery } from "../../../../lib/connectedNavigation"
import { getCountry, getCountryPlayers } from "../../../../services/countryService"
import { parsePlayerCatalogParams, type CatalogSearchParams } from "../../../../lib/playerCatalogParams"
import { DirectoryNav, DirectoryPagination } from "../../../components/DirectoryCatalog"
import { SquadSort, SquadList } from "../../../components/ClubExperience"
import { getPlayers } from "../../../../services/playerService"
import { getGameNationalRoster, getRealNationalRoster } from "../../../../services/nationalRepresentationCatalog.server"
import CountryFlag from "../../../components/CountryFlag"

type Props = { params: Promise<{ locale: string; slug: string }>; searchParams: Promise<CatalogSearchParams & { squad?: string | string[] }> }
export async function generateMetadata({ params, searchParams }: Props) {
  const { locale: value, slug } = await params
  const locale = requireLocale(value)
  const context = (await searchParams).membershipContext === "REAL" ? "REAL" : "GAME"
  const country = await getCountry(slug, context)
  return localizedMetadata(locale, `/selecoes/${encodeURIComponent(slug)}`, country ? countryName(country.name, locale) : clubText(locale, "missing"), !country)
}
export default async function CountryPage({ params, searchParams }: Props) {
  const { locale: value, slug } = await params
  const locale = requireLocale(value)
  const { squad: requestedSquad, ...query } = await searchParams
  const parsed = parsePlayerCatalogParams(query)
  const context = parsed.membershipContext ?? "GAME"
  const squad = typeof requestedSquad === "string" ? requestedSquad : undefined
  if (squad && (context === "REAL" ? squad !== "real" : !/^\d{1,12}$/.test(squad))) notFound()
  const nationalRoster = squad ? await (context === "REAL" ? getRealNationalRoster(slug) : getGameNationalRoster(squad, slug)) : null
  const country = !squad ? await getCountry(slug, context) : null
  const name = nationalRoster?.name ?? country?.name
  if (!name) notFound()
  const filters = { ...parsed, sort: SQUAD_SORTS.find(value => value === parsed.sort) ?? "overall-desc" as const,
    membershipContext: context, economicContext: context }
  const roster = nationalRoster ? await getPlayers(filters, { playerIds: nationalRoster.playerIds, locale })
    : await getCountryPlayers(country?.nationalities ?? [], filters, locale)
  const path = localizedHref(locale, `/selecoes/${encodeURIComponent(slug)}`)
  return <main className="playersPage directoryPage countryProfilePage">
    <DirectoryNav locale={locale} /><nav className="entityBreadcrumb" aria-label={clubText(locale, "countries")}><Link className="backButton" href={localizedHref(locale, `/selecoes?${countryCatalogQuery(context)}`)}>{clubText(locale, "countries")}</Link><span aria-hidden="true">›</span><span aria-current="page">{countryName(name, locale)}</span></nav>
    <header className="playersPageHeader countryProfileHero"><div className="countryHeroFlag"><CountryFlag locale={locale} country={name} game={context === "GAME"} /></div>
      <div><span className="sectionEyebrow">{clubText(locale, "countries")}</span><h1>{countryName(name, locale)}</h1>
      {!squad && <p>{clubText(locale, "registeredFrom").replace("{country}", countryName(name, locale))}</p>}
      {footballConfederation(name) && <span className="sectionEyebrow">{footballConfederation(name)}</span>}
      <span className="countryTotal"><strong>{roster.total}</strong> {clubText(locale, "registered")}</span></div>
    </header>{!squad && <p className="countryDisclaimer">{clubText(locale, "notCallup")} {clubText(locale, "nationalityCoverage")}</p>}
    <SquadSort locale={locale} {...filters} query={(() => { const query = new URLSearchParams(countryCatalogQuery(context, squad, filters)); for (const key of ['search', 'sort', 'page']) query.delete(key); return query })()} /><SquadList locale={locale} players={roster.players} catalog={countryCatalogQuery(context, squad, { ...filters, nationalTeam: context === "GAME" ? squad : undefined })} />
    <DirectoryPagination locale={locale} {...roster} label={clubText(locale, "registered")} href={page => `${path}?${countryCatalogQuery(context, squad, { ...filters, page })}`} />
  </main>
}
