import { getPlayers } from "../../../../services/playerService"
import { PLAYER_SEARCH_POSITIONS, parsePlayerCatalogParams } from "../../../../lib/playerCatalogParams"

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams
  const position = query.get("position")
  const locale = query.get("locale")
  if (!PLAYER_SEARCH_POSITIONS.some(value => value === position) || !["pt", "en"].includes(locale ?? "")) return new Response(null, {status:400})
  const params = parsePlayerCatalogParams({position, search:query.get("q"), page:query.get("page"),
    clubState:query.get("free") === "1" ? "FREE_AGENT" : undefined, membershipContext:"GAME",pageSize:8,sort:"overall-desc"})
  const result = await getPlayers(params, {publicSearch:true, locale:locale as "pt" | "en"})
  // Bounded public discovery payload; full planning data is read by the shared member reader after selection.
  const players = result.players.map(player => ({id:player.id,slug:player.slug,name:player.name,position:player.position,
    secondaryPosition:player.secondaryPosition,secondaryPositions:player.secondaryPositions,baseOverall:player.baseOverall,
    potential:player.potential,age:player.age,image:player.image,club:player.club,fcIq:player.fcIq,eaAvailability:player.eaAvailability,
    market:null,weeklyWage:null}))
  return Response.json({players,page:result.page,totalPages:result.totalPages},{headers:{"Cache-Control":"private, no-store"}})
}
