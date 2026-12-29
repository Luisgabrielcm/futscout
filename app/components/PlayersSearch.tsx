"use client"

import { useState, useTransition, type FormEvent, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { localizedHref, t, type Locale } from "../../lib/i18n"
import { displayPosition } from "../../lib/i18n/presentation"
import {displayNationality} from '../../lib/i18n/countries'
import { FC_IQ_CODES, type FcIqFilterLevel } from "../../lib/fcIq"
import { englishFcIqRole } from "../../lib/i18n/fcIq"
import { PLAYER_SEARCH_POSITIONS, PLAYER_SEARCH_SORTS, playerCatalogQuery, removePlayerCatalogFilter, type GetPlayersParams } from "../../lib/playerCatalogParams"
import CatalogOptionPicker from './CatalogOptionPicker'
import type { SearchOption } from '../../services/playerSearchOptions.server'
import { useHydrationReady } from './useHydrationReady'
<<<<<<< HEAD
import SmartSearchInput from './SmartSearchInput'
=======
import { withFavoriteList, type FavoriteListIntent } from '../../lib/favoriteListNavigation'
>>>>>>> 4c08545f1e13535ac928a09dd4d72140bec88d44


const filterLabels = {
  minHeight: ['Altura mínima (cm)', 'Minimum height (cm)'], maxHeight: ['Altura máxima (cm)', 'Maximum height (cm)'],
  minSkillMoves: ['Fintas mínimas (1–5)', 'Minimum skill moves (1–5)'], minWeakFoot: ['Perna ruim mínima (1–5)', 'Minimum weak foot (1–5)'],
  minAge: ['Idade mínima', 'Minimum age'], maxAge: ['Idade máxima', 'Maximum age'],
  minOverall: ['OVR mínimo', 'Minimum OVR'], maxOverall: ['OVR máximo', 'Maximum OVR'],
  minPotential: ['Potencial mínimo', 'Minimum potential'], maxPotential: ['Potencial máximo', 'Maximum potential'],
  minValue: ['Valor mínimo (€)', 'Minimum value (€)'], maxValue: ['Valor máximo (€)', 'Maximum value (€)'],
  minWeeklyWage: ['Salário mínimo (€/semana)', 'Minimum salary (€/week)'], maxWeeklyWage: ['Salário máximo (€/semana)', 'Maximum salary (€/week)'],
  minContractYear: ['Contrato desde o ano', 'Contract from year'], maxContractYear: ['Contrato até o ano', 'Contract to year'],
  minReleaseClause: ['Cláusula mínima (€)', 'Minimum clause (€)'], maxReleaseClause: ['Cláusula máxima (€)', 'Maximum clause (€)'],
  minPace: ['Ritmo mínimo', 'Minimum pace'], minShooting: ['Finalização mínima', 'Minimum shooting'],
  minPassing: ['Passe mínimo', 'Minimum passing'], minDribbling: ['Drible mínimo', 'Minimum dribbling'],
  minDefending: ['Defesa mínima', 'Minimum defending'], minPhysical: ['Físico mínimo', 'Minimum physical'],
} as const

const roleSuffix = { normal: "", plus: "+", plusplus: "++" } satisfies Record<FcIqFilterLevel, string>

type LeagueOption = { id: string; name: string; slug: string }
type ClubOption = { id: string; name: string; league: string }

const sortLabels = {
  overall: ["Overall", "Overall"],
  potential: ["Potencial", "Potential"],
  value: ["Valor de mercado", "Market value"],
  wage: ["Salário semanal", "Weekly salary"],
  age: ["Idade", "Age"],
  name: ["Nome", "Name"],
  position: ["Posição", "Position"], nationality: ["Nacionalidade", "Nationality"],
  club: ["Clube", "Club"], league: ["Liga", "League"], contract: ["Contrato", "Contract"],
} as const

export default function PlayersSearch({ locale = "pt", applied = {}, leagues = [], clubs = [], optionSeed, revision, playerCount, total, children, favoriteListId }: {
  locale?: Locale
  applied?: GetPlayersParams
  leagues?: LeagueOption[]
  clubs?: ClubOption[]
  optionSeed?: { league: SearchOption | null; club: SearchOption | null }
  revision?: string | null
  total?: number
  playerCount: number
  children?: ReactNode
  favoriteListId?: FavoriteListIntent
}) {
  const ready = useHydrationReady()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [mobileFilters, setMobileFilters] = useState(false)
  const [league, setLeague] = useState(applied.league ?? "")
  const [club, setClub] = useState(applied.currentClub ?? "")
  const [reset, setReset] = useState(0)
  const [leagueChoice, setSelectedLeague] = useState<SearchOption | null>(optionSeed?.league ?? (() => { const found = leagues.find(row => row.slug === applied.league); return found ? { value: found.slug, label: found.name } : null })())
  const [clubChoice, setSelectedClub] = useState<SearchOption | null>(optionSeed?.club ?? (() => { const found = clubs.find(row => row.id === applied.currentClub); return found ? { value: found.id, label: found.name, league: found.league } : null })())
  const selectedLeague = optionSeed && league === applied.league ? optionSeed.league : leagueChoice
  const selectedClub = optionSeed && club === applied.currentClub ? optionSeed.club : clubChoice
  const en = locale === "en"
  const path = localizedHref(locale, "/jogadores")
  const context = applied.membershipContext ?? "GAME"
  const clearQuery = withFavoriteList(context === "REAL" ? "membershipContext=REAL" : "", favoriteListId)
  const sort = PLAYER_SEARCH_SORTS.find(value => value === applied.sort) ?? "overall-desc"

  const role = applied.fcIq === undefined ? undefined : FC_IQ_CODES[applied.fcIq]
  const roleLabel = role && [
    displayPosition(role.position, locale),
    (en ? englishFcIqRole(role.name, role.position) : role.name) +
      (applied.fcIqLevel ? roleSuffix[applied.fcIqLevel] : role.familiarity),
  ].join(" · ")

  function navigate(form: HTMLFormElement, changedContext = false) {
    const fields = Object.fromEntries(new FormData(form))
    if(applied.searchKind==='name'&&fields.search===applied.search)fields.searchKind='name'
    if (changedContext) {
      delete fields.league
      delete fields.currentClub
    }
    const query = withFavoriteList(playerCatalogQuery(fields), favoriteListId)
    startTransition(() => router.push(query ? `${path}?${query}` : path))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    navigate(event.currentTarget)
  }

  return <>
    <form action={path} method="get" className="playerSearchForm" data-filters-expanded={mobileFilters} onSubmit={submit} aria-busy={pending}>
      {favoriteListId !== undefined && <input type="hidden" name="list" value={favoriteListId ?? ""} />}
      {(["nationalTeam", "parentClub",'positions','clubSearch','leagueSearch','nationality','fcIq','fcIqLevel','playStyle','playStyleLevel',...Object.keys(filterLabels)] as (keyof GetPlayersParams)[]).map(key => applied[key] !== undefined ? <input key={key} type="hidden" name={key} value={String(applied[key])} /> : null)}
      <label className="playerSearchField playerSearchQuery">
        <span className="srOnly">{t(locale, "Pesquisar jogador, clube ou nacionalidade")}</span>
        <SmartSearchInput key={playerCatalogQuery(applied)} locale={locale} context={context} purpose="players" catalog={playerCatalogQuery(applied)} id="player-search" name="search" maxLength={200} defaultValue={applied.search}
          placeholder={t(locale, "Pesquisar jogador, clube ou nacionalidade")} />
      </label>
      <label className="playerSearchField">{en ? "Context" : "Contexto"}
        <select name="membershipContext" defaultValue={context} onChange={event => {
          if (event.currentTarget.form) navigate(event.currentTarget.form, true)
        }}>
          <option value="GAME">EA FC 27</option>
          <option value="REAL">{en ? "Real life" : "Vida real"}</option>
        </select>
      </label>
      <label className="playerSearchField" data-secondary-filter>{en ? "Status" : "Situação"}
        <select name="clubState" defaultValue={applied.clubState ?? ""}>
          <option value="">{en ? "All" : "Todos"}</option>
          <option value="FREE_AGENT">{en ? "Free agents" : "Agentes livres"}</option>
          <option value="CLUB">{en ? "With a club" : "Com clube"}</option>
          <option value="LOAN">{en ? "On loan" : "Emprestados"}</option>
        </select>
      </label>
      <label className="playerSearchField">{en ? "Position" : "Posição"}
        <select id="position" name="position" defaultValue={applied.position ?? ""}>
          <option value="">{t(locale, "Todas as posições")}</option>
          {PLAYER_SEARCH_POSITIONS.map(position => <option key={position} value={position}>{displayPosition(position, locale)}</option>)}
        </select>
      </label>
      <label className="playerSearchField" data-secondary-filter>{t(locale, "Liga")}
        <CatalogOptionPicker key={`league:${context}:${reset}`} name="league" label={t(locale, 'Liga')} placeholder={t(locale, 'Todas as ligas')}
          locale={locale} context={context} kind="leagues" value={league} selected={selectedLeague} revision={revision}
          onChange={(next, option) => { setLeague(next); setSelectedLeague(option ?? null); if (next && selectedClub?.league !== next) { setClub(''); setSelectedClub(null) } }} />
      </label>
      <label className="playerSearchField" data-secondary-filter>{en ? "Club" : "Clube"}
        <CatalogOptionPicker key={`club:${context}:${league}:${reset}`} name="currentClub" label={en ? 'Club' : 'Clube'} placeholder={en ? 'All clubs' : 'Todos os clubes'}
          locale={locale} context={context} kind="clubs" value={club} selected={selectedClub} league={league} revision={revision}
          onChange={(next, option) => { setClub(next); setSelectedClub(option ?? null) }} />
      </label>
      <label className="playerSearchField" data-secondary-filter>{t(locale, "Ordenar por")}
        <select id="sortBy" name="sort" defaultValue={sort}>
          {PLAYER_SEARCH_SORTS.map(value => {
            if(value==='relevance')return <option key={value} value={value}>{en?'Relevance':'Relevância'}</option>
            const field = value.split("-")[0] as keyof typeof sortLabels
            return <option key={value} value={value}>{sortLabels[field][en ? 1 : 0]} {value.endsWith("-asc") ? "↑" : "↓"}</option>
          })}
        </select>
      </label>
      <button type="button" className="uiButton catalogMobileFilters" disabled={!ready} aria-expanded={mobileFilters} onClick={() => setMobileFilters(!mobileFilters)}>{en ? "Filters and sorting" : "Filtros e ordenação"}</button>
      <div className="playerSearchActions">
        <button className="uiButton uiButtonPrimary" type="submit" disabled={pending}>{en ? "Search players" : "Buscar jogadores"}</button>
        <Link className="uiButton uiButtonSecondary" href={path + (clearQuery ? "?" + clearQuery : "")}
          onClick={event => {
            event.currentTarget.closest("form")?.reset()
            setLeague("")
            setClub("")
            setSelectedLeague(null); setSelectedClub(null); setReset(value => value + 1)
          }}>{en ? "Clear" : "Limpar"}</Link>
      </div>
    </form>
    <div className="catalogActiveFilters" aria-label={en ? 'Active filters' : 'Filtros ativos'}>
      {Object.entries(applied).filter(([key, value]) => value !== undefined && !['searchKind','page', 'pageSize', 'sort', 'membershipContext', 'economicContext', 'fcIqLevel', 'playStyleLevel'].includes(key)).map(([key, value]) => {
        const labels = filterLabels[key as keyof typeof filterLabels]
        const label = key==='positions'?(en?'Positions':'Posições'):key==='clubSearch'?(en?'Clubs':'Clubes'):key==='leagueSearch'?(en?'Leagues':'Ligas'):labels ? labels[en ? 1 : 0] : key === 'nationality' ? (en ? 'Nationality' : 'Nacionalidade') : key === 'preferredFoot' ? (en ? 'Preferred foot' : 'Pé preferido') : key === 'nationalTeam' ? (en ? 'National team' : 'Seleção') : key === 'parentClub' ? (en ? 'Parent club' : 'Clube de origem') : key === 'fcIq' ? 'FC IQ' : key === 'playStyle' ? 'PlayStyle' : key === 'position' ? (en ? 'Position' : 'Posição') : key === 'search' ? (en ? 'Search' : 'Busca') : key === 'league' ? (en ? 'League' : 'Liga') : key === 'currentClub' ? (en ? 'Club' : 'Clube') : (en ? 'Status' : 'Situação')
        const shown = key === 'nationality'?displayNationality(String(value),locale):key === 'positions'?String(value).split(',').map(p=>displayPosition(p,locale)).join(', '):key === 'position' ? displayPosition(String(value), locale) : key === 'fcIq' ? roleLabel : key === 'league' ? selectedLeague?.label ?? value : key === 'currentClub' ? selectedClub?.label ?? value : String(value)
        const query = withFavoriteList(removePlayerCatalogFilter({ ...applied, ...(key === 'fcIq' ? { fcIqLevel: undefined } : key === 'playStyle' ? { playStyleLevel: undefined } : {}) }, key as keyof GetPlayersParams), favoriteListId)
        return <Link key={key} prefetch={false} href={query ? path + '?' + query : path} aria-label={(en ? 'Remove ' : 'Remover ') + label + ': ' + shown}>{label}: {shown} ×</Link>
      })}
    </div>
    <div className="playersResultsSummary" role="status"><strong>{(total ?? playerCount).toLocaleString(en ? 'en-GB' : 'pt-BR')}</strong> {t(locale, (total ?? playerCount) === 1 ? 'jogador encontrado' : 'jogadores encontrados')}</div>
    {playerCount > 0 ? <>{children}</>
      : <p className="playersEmpty">{t(locale, "Nenhum jogador encontrado")}</p>}
  </>
}
