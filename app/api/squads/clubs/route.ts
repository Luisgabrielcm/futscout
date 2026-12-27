import { getClubs, getClubBySlug, getClubRoster } from "../../../../services/clubService"
import { readCatalogueQuery } from "../../../../lib/prismaReadOnly"
import { isPlayerSlug } from "../../../../lib/playerSelections"
import { nativeClubSquadSetup } from "../../../../lib/squadNativeLineup"
import { selectedEaCatalog } from "../../../../lib/selectedEaCatalog.server"
import { SQUAD_PLAYER_LIMIT } from "../../../../lib/squadBuilder"
import { resolveAssetSource } from "../../../../lib/assetPipeline"

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams
  const context = query.get("context")
  if (context !== "GAME" && context !== "REAL") return new Response(null, { status: 400 })
  const slug = query.get("club")
  const headers = { "Cache-Control": "private, no-store" }
  const logoSlugs = query.getAll("logo")
  if (logoSlugs.length) {
    if (logoSlugs.length > 16 || logoSlugs.some(value => !isPlayerSlug(value))) return new Response(null, { status: 400 })
    const unique = [...new Set(logoSlugs)]
    const clubs = await readCatalogueQuery(() => Promise.all(unique.map(value => getClubBySlug(value, context))))
    return Response.json({ logos: unique.map((value, index) => ({ slug: value,
      src: resolveAssetSource(clubs[index]?.asset, "club") })) }, { headers })
  }
  if (slug) {
    if (!isPlayerSlug(slug)) return new Response(null, { status: 400 })
    const result = await readCatalogueQuery(async () => {
      const club = await getClubBySlug(slug, context)
      if (!club) return null
      const roster = await getClubRoster(club.id, query.get("locale") === "en" ? "en" : "pt", context)
      const setup = context === "GAME" ? nativeClubSquadSetup(roster, selectedEaCatalog()) : null
      return { club: { slug: club.slug, name: club.name }, players: roster.map(player => player.slug), total: roster.length, expected: club._count.players,
        candidates: roster.map(player => ({ slug: player.slug, position: player.position, secondaryPosition: player.secondaryPosition, secondaryPositions: player.secondaryPositions, baseOverall: player.officialOverall })),
        // Keep only the version needed by the current-lineup proof. Internal
        // source digests and native club identifiers stay on the server.
        setup: setup ? { formation: setup.formation, lineup: setup.lineup,
          source: { kind: setup.source.kind, ...(setup.source.version ? {version:setup.source.version} : {}) } } : null }
    })
    if (!result) return new Response(null, { status: 404 })
    if (result.total !== result.expected) return Response.json({ code: "ROSTER_INCOMPLETE" }, { status: 409, headers })
    if (result.total > SQUAD_PLAYER_LIMIT) return Response.json({ code: "SQUAD_CAPACITY", total: result.total }, { status: 422, headers })
    return Response.json(result, { headers })
  }
  const result = await getClubs({ search: query.get("q")?.slice(0, 120), page: query.get("page"), membershipContext: context }, { careerDirectory: context === "GAME" })
  return Response.json({ clubs: result.clubs.map(club => ({ slug: club.slug, name: club.name, count: club._count.players, asset: club.asset })), total: result.total, page: result.page, totalPages: result.totalPages }, { headers })
}
