import { requireLocale } from "../../../lib/i18n/server"
import { localizedMetadata } from "../../../lib/i18n/metadata"
import { parsePlayersParam, FAVORITES_LIMIT } from "../../../lib/playerSelections"
import { readSquadMembers } from "../../../services/squadRead.server"
import { DirectoryNav } from "../../components/DirectoryCatalog"
import SquadsView from "../../components/SquadsView"
import "../../components/squads.css"
import { workspaceId } from "../../../lib/scoutWorkspace"

export default async function SquadsPage({ params, searchParams }: {
  params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const locale = requireLocale((await params).locale)
  const query = await searchParams
  const context = "GAME" as const
  const editor = typeof query.squad === "string" && !!workspaceId(query.squad)
  const requested = editor ? parsePlayersParam(query.players, FAVORITES_LIMIT) : []
  const players = editor ? await readSquadMembers(requested, locale, context) : []
  return <main className="playersPage directoryPage squadsPage">
    <DirectoryNav locale={locale} />
    <SquadsView locale={locale} context={context} requested={requested} players={players} />
  </main>
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = requireLocale((await params).locale)
  return localizedMetadata(locale, "/elencos", locale === "pt" ? "Elencos" : "Squads", true)
}
