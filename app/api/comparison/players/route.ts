import { parsePlayersParam } from '../../../../lib/playerSelections'
import { searchComparisonPlayers, selectedComparisonIdentities } from '../../../../services/comparisonIdentity.server'

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams, locale = params.get('locale'), context = params.get('context')
  const query = (params.get('q') ?? '').trim(), page = Number(params.get('page') ?? '1'), selected = params.get('players')
  const headers = { 'Cache-Control': 'private, no-store' }
  if (!['pt', 'en'].includes(locale ?? '') || !['GAME', 'REAL'].includes(context ?? '') || query.length > 120 ||
    !Number.isSafeInteger(page) || page < 1 || page > 5000 || (selected !== null && (query || selected.length > 330))) {
    return Response.json({ error: 'INVALID_COMPARISON_SEARCH' }, { status: 400, headers })
  }
  const language = locale as 'pt' | 'en', mode = context as 'GAME' | 'REAL'
  try {
    if (selected !== null) return Response.json({ players: await selectedComparisonIdentities(parsePlayersParam(selected), language, mode) }, { headers })
    if (query.length < 2) return Response.json({ players: [], page: 1, totalPages: 1 }, { headers })
    return Response.json(await searchComparisonPlayers(query, language, mode, page), { headers })
  }
  catch { return Response.json({ error: 'COMPARISON_SEARCH_UNAVAILABLE' }, { status: 503, headers }) }
}
