import { requireLocale } from "../../../lib/i18n/server"
import { localizedMetadata } from "../../../lib/i18n/metadata"
import { parsePlayersParam, FAVORITES_LIMIT } from "../../../lib/playerSelections"
import { readSquadMembers } from "../../../services/squadRead.server"
import { getPlayers } from "../../../services/playerService"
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
  const search = editor && typeof query.q === "string" ? query.q.trim().slice(0, 120) : ""
  const [players, result] = await Promise.all([
    editor ? readSquadMembers(requested, locale, context) : [],
    search.length >= 2 ? getPlayers({ search, membershipContext: context, pageSize: 8, sort: "overall-desc" }, { publicSearch: true, locale }) : null,
  ])
  return <main className="playersPage directoryPage squadsPage">
    <DirectoryNav locale={locale} />
    <SquadsView locale={locale} context={context} requested={requested} players={players}
      results={(result?.players ?? []).map(player => ({ slug: player.slug, name: player.name, position: player.position,
        baseOverall: player.baseOverall, club: player.club?.name ?? null }))} />
  </main>
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = requireLocale((await params).locale)
  return localizedMetadata(locale, "/elencos", locale === "pt" ? "Elencos" : "Squads", true)
}
