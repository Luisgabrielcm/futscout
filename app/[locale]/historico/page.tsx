import { requireLocale } from "../../../lib/i18n/server"
import { localizedMetadata } from "../../../lib/i18n/metadata"
import ScoutHistory from "../../components/ScoutHistory"

type Props = { params: Promise<{ locale: string }> }
export default async function HistoryPage({ params }: Props) {
  const locale = requireLocale((await params).locale)
  return <main className="playersPage directoryPage">
    <header className="playersPageHeader"><h1>{locale === "en" ? "History" : "Histórico"}</h1></header>
    <ScoutHistory locale={locale} />
  </main>
}

export async function generateMetadata({ params }: Props) {
  const locale = requireLocale((await params).locale)
  return localizedMetadata(locale,"/historico",locale === "en" ? "History" : "Histórico",true)
}
