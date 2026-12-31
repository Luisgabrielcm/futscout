import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { locale as rootLocale } from "next/root-params"
import "../globals.css"
import SiteNav from "../components/SiteNav"
import { t, localeTags } from "../../lib/i18n"
import { isLocale } from "../../lib/i18n/config"
import { Suspense } from "react"
import GrowthMeasurement from "../components/GrowthMeasurement"
import CatalogRevisionObserver from '../components/CatalogRevisionObserver'
import PageNavigationScope from '../components/PageNavigation'
import ComparisonTray from '../components/ComparisonTray'
import AccountBoundary from '../components/accounts/AccountBoundary'
import AudienceMeasurement from '../components/accounts/AudienceMeasurement'

type Props = { children: React.ReactNode; params: Promise<{ locale: string }> }
export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) redirect("/pt")
  return {
    title: { default: "FutScout — Career Mode", template: "%s | FutScout" },
    description: t(locale, "Explore jogadores, clubes e ligas para planejar seu Modo Carreira."),
    icons: { icon: "/icon.svg" },
  }
}
export default async function RootLayout({ children }: LayoutProps<"/[locale]">) {
  const locale = await rootLocale()
  if (!isLocale(locale)) redirect("/pt")
  return <html lang={localeTags[locale]} className="h-full antialiased">
    <body className="min-h-full flex flex-col">
      <a href="#main-content" className="skipLink">{t(locale, "Pular para o conteúdo")}</a>
      <AccountBoundary locale={locale} enabled={globalThis.process?.env.NEXT_PUBLIC_ACCOUNTS_ENABLED==='1'}><div className="siteShell">
        <SiteNav locale={locale} nationalTeamsEnabled={globalThis.process?.env.FUTSCOUT_NATIONAL_TEAMS_PUBLIC === "1"} />
        <div className="siteContent" id="main-content" tabIndex={-1}>
          <Suspense fallback={null}><ComparisonTray locale={locale} /></Suspense>
          <PageNavigationScope locale={locale}>{children}</PageNavigationScope>
        </div>
      </div></AccountBoundary>
      <Suspense fallback={null}><CatalogRevisionObserver /></Suspense>
      <Suspense fallback={null}>
        <AudienceMeasurement locale={locale} enabled={globalThis.process?.env.NEXT_PUBLIC_ACCOUNT_ANALYTICS_ENABLED==='1'}/>
        <GrowthMeasurement locale={locale} measurementId={globalThis.process?.env.NEXT_PUBLIC_ACCOUNT_ANALYTICS_ENABLED==='1'?undefined:globalThis.process?.env.NEXT_PUBLIC_GA_MEASUREMENT_ID} />
      </Suspense>
    </body>
  </html>
}
