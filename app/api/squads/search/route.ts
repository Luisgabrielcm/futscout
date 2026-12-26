import { getPlayers, getPlayerSearchOptions } from "../../../../services/playerService"
import { PLAYER_SEARCH_POSITIONS, parsePlayerCatalogParams } from "../../../../lib/playerCatalogParams"
import { squadCandidatePresentation } from "../../../../lib/squadCandidatePresentation"
import { publicSquadFcIq } from "../../../../lib/squadFcIq"

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams
  const position = query.get("position")
  const locale = query.get("locale")
  const context = query.get("context") ?? "GAME"
  if (position && !PLAYER_SEARCH_POSITIONS.some(value => value === position) || !["pt", "en"].includes(locale ?? "") || !["GAME", "REAL"].includes(context)) return new Response(null, {status:400})
  if (query.get("options") === "1") {
    const options = await getPlayerSearchOptions(context as "GAME" | "REAL")
    return Response.json(options, {headers:{"Cache-Control":"private, no-store"}})
  }
  const params = parsePlayerCatalogParams({position, search:query.get("q"), page:query.get("page"),
    maxAge:query.get("maxAge"), minOverall:query.get("minOverall"), currentClub:query.get("currentClub"), league:query.get("league"),
    clubState:query.get("free") === "1" ? "FREE_AGENT" : undefined, membershipContext:context, economicContext:context,pageSize:12,sort:query.get("sort")})
  const result = await getPlayers(params, {publicSearch:true, locale:locale as "pt" | "en"})
  // Bounded public discovery payload; full planning data is read by the shared member reader after selection.
  const players = result.players.map(player => ({id:player.id,slug:player.slug,name:player.name,position:player.position,
    secondaryPosition:player.secondaryPosition,secondaryPositions:player.secondaryPositions,baseOverall:player.baseOverall,
    potential:player.potential,age:player.age,image:player.image,club:player.club?.name ?? null,fcIq:publicSquadFcIq(player.fcIq),
    candidatePresentation:squadCandidatePresentation(player, locale as "pt" | "en", context as "GAME" | "REAL"),
    market:null,weeklyWage:null}))
  return Response.json({players,page:result.page,totalPages:result.totalPages},{headers:{"Cache-Control":"private, no-store"}})
}
