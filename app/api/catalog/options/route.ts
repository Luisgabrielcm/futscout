import { getSearchOptionPage } from '../../../../services/playerSearchOptions.server'
import { publicReadVersion, currentPublicReadRevision } from '../../../../services/publicReadProjection.server'

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams, context = q.get('context'), kind = q.get('kind')
  const query = q.get('q') ?? '', league = q.get('league') ?? '', page = Number(q.get('page') ?? '1'), version = q.get('version')
  const noCache = { 'Cache-Control': 'private, no-store' }
  if (!['GAME', 'REAL'].includes(context ?? '') || !['clubs', 'leagues'].includes(kind ?? '') || query.length > 120 ||
    league.length > 160 || !Number.isSafeInteger(page) || page < 1 || page > 5000 || (version !== null && !/^[a-f0-9]{64}$/.test(version)))
    return Response.json({ code: 'INVALID_FILTER_OPTIONS' }, { status: 400, headers: noCache })
  const revision = await publicReadVersion()
  if (version && version !== revision) return Response.json({ code: 'SOURCE_REVISION_CHANGED', revision }, { status: 409, headers: noCache })
  const result = await getSearchOptionPage(context as 'GAME' | 'REAL', kind as 'clubs' | 'leagues', query, league, page)
  const after=(await currentPublicReadRevision())?.token??null
  if(after!==revision)return Response.json({code:'SOURCE_REVISION_CHANGED',revision:after},{status:409,headers:noCache})
  return Response.json({ ...result, revision }, { headers: version && revision ? {
    'Cache-Control': 'public, max-age=0, must-revalidate', 'Vercel-CDN-Cache-Control': 'public, s-maxage=86400',
    'ETag': `"${revision}:${context}:${kind}:${page}:${encodeURIComponent(league)}:${encodeURIComponent(query)}"`,
  } : noCache })
}
