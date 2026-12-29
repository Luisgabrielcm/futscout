import 'server-only'
import { getPlayerSearchOptions } from './playerService'
import { projectPublicRead } from './publicReadProjection.server'
import { searchRelevance } from '../lib/searchNormalization'
import { catalogueClubSearchAliases } from '../lib/catalogueClubSearch.server'

export type SearchOption = { value: string; label: string; league?: string }
export type SearchOptionPage = { items: SearchOption[]; page: number; totalPages: number; total: number }
const normalized = (value: string) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()

export async function getSearchOptionSeed(context: 'GAME' | 'REAL', selected: { league?: string; currentClub?: string }) {
  if (!selected.league && !selected.currentClub) return { league: null, club: null }
  return projectPublicRead('search:seed', [context, selected], async () => {
    const source = await getPlayerSearchOptions(context)
    const league = source.leagues.find(row=>row.slug===selected.league)
    const club = source.clubs.find(row=>row.id===selected.currentClub)
    return { league: league ? { value: league.slug, label: league.name } : null,
      club: club ? { value: club.id, label: club.name, league: club.league } : null }
  })
}

/** Existing eligibility and context rules remain authoritative; paginate only the transport. */
export async function getSearchOptionPage(context: 'GAME' | 'REAL', kind: 'clubs' | 'leagues', query: string, league: string, page: number): Promise<SearchOptionPage> {
  const source = await getPlayerSearchOptions(context), q = normalized(query.trim().slice(0, 120))
  const all: SearchOption[] = kind === 'clubs'
    ? source.clubs.filter(row => !league || row.league === league).map(row => ({ value: row.id, label: row.name, league: row.league }))
    : source.leagues.map(row => ({ value: row.slug, label: row.name }))
  const aliases=new Set(kind==='clubs'&&q?catalogueClubSearchAliases(q):[])
  const matched = q ? all.filter(row => searchRelevance(row.label,q)>0||aliases.has(row.value)) : all
  const totalPages = Math.max(1, Math.ceil(matched.length / 40)), selectedPage = Math.max(1, Math.min(page, totalPages))
  return { items: matched.slice((selectedPage - 1) * 40, selectedPage * 40), page: selectedPage, totalPages, total: matched.length }
}
