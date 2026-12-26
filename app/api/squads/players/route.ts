import { readSquadMembers } from "../../../../services/squadRead.server"
import { isPlayerSlug } from "../../../../lib/playerSelections"
import { SQUAD_PLAYER_LIMIT } from "../../../../lib/squadBuilder"

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.includes("application/json")) return new Response(null, { status: 415 })
  const text = await request.text()
  if (text.length > 32_000) return new Response(null, { status: 413 })
  let body
  try { body = JSON.parse(text) } catch { return new Response(null, { status: 400 }) }
  if (!body || !["GAME", "REAL"].includes(body.context) || !["pt", "en"].includes(body.locale) ||
    !Array.isArray(body.players) || body.players.length > SQUAD_PLAYER_LIMIT || !body.players.every(isPlayerSlug) ||
    body.lineupVersion !== undefined && (typeof body.lineupVersion !== "string" || !body.lineupVersion.length || body.lineupVersion.length > 12)) return new Response(null, { status: 400 })
  const players = await readSquadMembers(body.players, body.locale, body.context, body.lineupVersion)
  return Response.json({ players }, { headers: { "Cache-Control": "private, no-store" } })
}
