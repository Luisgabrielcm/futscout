"use client"

import { useState, useTransition, type FormEvent, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { localizedHref, t, type Locale } from "../../lib/i18n"
import { displayPosition } from "../../lib/i18n/presentation"
import { FC_IQ_CODES, type FcIqFilterLevel } from "../../lib/fcIq"
import { englishFcIqRole } from "../../lib/i18n/fcIq"
import SavedSearches from "./SavedSearches"
import { PLAYER_SEARCH_POSITIONS, PLAYER_SEARCH_SORTS, playerCatalogQuery, removePlayerCatalogFilter, NUMERIC_FILTER_LIMITS, type GetPlayersParams } from "../../lib/playerCatalogParams"
import { styles as playStyles, getPlayStyleVisual } from '../../lib/playStyleAssets'
import CatalogOptionPicker from './CatalogOptionPicker'
import type { SearchOption } from '../../services/playerSearchOptions.server'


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
} as const

export default function PlayersSearch({ locale = "pt", applied = {}, leagues = [], clubs = [], optionSeed, revision, playerCount, total, children }: {
  locale?: Locale
  applied?: GetPlayersParams
  leagues?: LeagueOption[]
  clubs?: ClubOption[]
  optionSeed?: { league: SearchOption | null; club: SearchOption | null }
  revision?: string | null
  total?: number
  playerCount: number
  children?: ReactNode
}) {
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
  const sort = PLAYER_SEARCH_SORTS.find(value => value === applied.sort) ?? "overall-desc"

  const role = applied.fcIq === undefined ? undefined : FC_IQ_CODES[applied.fcIq]
  const roleLabel = role && [
    displayPosition(role.position, locale),
    (en ? englishFcIqRole(role.name, role.position) : role.name) +
      (applied.fcIqLevel ? roleSuffix[applied.fcIqLevel] : role.familiarity),
  ].join(" · ")

  function navigate(form: HTMLFormElement, changedContext = false) {
    const fields = Object.fromEntries(new FormData(form))
    if (changedContext) {
      delete fields.league
      delete fields.currentClub
    }
    const query = playerCatalogQuery(fields)
    startTransition(() => router.push(query ? `${path}?${query}` : path))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    navigate(event.currentTarget)
  }

  return <>
    <form action={path} method="get" className="playerSearchForm" data-filters-expanded={mobileFilters} onSubmit={submit} aria-busy={pending}>
      {(["nationalTeam", "parentClub"] as const).map(key => applied[key] ? <input key={key} type="hidden" name={key} value={applied[key]} /> : null)}
      <label className="playerSearchField playerSearchQuery">
        <span className="srOnly">{t(locale, "Pesquisar jogador, clube ou nacionalidade")}</span>
        <input id="player-search" name="search" type="search" maxLength={200} defaultValue={applied.search}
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
            const field = value.split("-")[0] as keyof typeof sortLabels
            return <option key={value} value={value}>{sortLabels[field][en ? 1 : 0]} {value.endsWith("-asc") ? "↑" : "↓"}</option>
          })}
        </select>
      </label>
      <details className="catalogMoreFilters" open={Object.keys(NUMERIC_FILTER_LIMITS).some(key => applied[key as keyof GetPlayersParams] !== undefined) || !!applied.fcIq || !!applied.playStyle || !!applied.nationality || !!applied.preferredFoot}>
        <summary>{en ? 'More filters' : 'Mais filtros'}</summary>
        <div className="catalogFilterGrid">
          <label className="playerSearchField">{en ? "Nationality" : "Nacionalidade"}<input name="nationality" maxLength={200} defaultValue={applied.nationality} /></label>
          <label className="playerSearchField">{en ? "Preferred foot" : "Pé preferido"}<select name="preferredFoot" defaultValue={applied.preferredFoot ?? ""}><option value="">{en ? "Any" : "Qualquer"}</option><option value="Direito">{en ? "Right" : "Direito"}</option><option value="Esquerdo">{en ? "Left" : "Esquerdo"}</option></select></label>
          {Object.entries(filterLabels).map(([key, labels]) => <label key={key} className="playerSearchField">{labels[en ? 1 : 0]}
            <input type="number" inputMode="numeric" name={key} min={NUMERIC_FILTER_LIMITS[key as keyof typeof NUMERIC_FILTER_LIMITS][0]}
              max={NUMERIC_FILTER_LIMITS[key as keyof typeof NUMERIC_FILTER_LIMITS][1]} step="1" defaultValue={applied[key as keyof GetPlayersParams] as number | undefined} /></label>)}
          <label className="playerSearchField">FC IQ<select name="fcIq" defaultValue={applied.fcIq ?? ''}>
            <option value="">{en ? 'All roles' : 'Todas as funções'}</option>
            {Object.entries(FC_IQ_CODES).map(([code, value]) => <option value={code} key={code}>{displayPosition(value.position, locale)} · {en ? englishFcIqRole(value.name, value.position) : value.name}</option>)}
          </select></label>
          <label className="playerSearchField">{en ? 'Role familiarity' : 'Familiaridade da função'}<select name="fcIqLevel" defaultValue={applied.fcIqLevel ?? ''}>
            <option value="">{en ? 'Any' : 'Qualquer'}</option><option value="normal">Normal</option><option value="plus">+</option><option value="plusplus">++</option>
          </select></label>
          <label className="playerSearchField">PlayStyle<select name="playStyle" defaultValue={applied.playStyle ?? ''}>
            <option value="">{en ? 'All' : 'Todos'}</option>{playStyles.map(style => <option key={style.key} value={style.key}>{getPlayStyleVisual({ id: style.key, name: style.name, level: "normal" }, locale).displayName}</option>)}
          </select></label>
          <label className="playerSearchField">PlayStyle+<select name="playStyleLevel" defaultValue={applied.playStyleLevel ?? ''}>
            <option value="">{en ? 'Any level' : 'Qualquer nível'}</option><option value="plus">PlayStyle+</option></select></label>
        </div>
      </details>
      <button type="button" className="uiButton catalogMobileFilters" aria-expanded={mobileFilters} onClick={() => setMobileFilters(!mobileFilters)}>{en ? "Filters and sorting" : "Filtros e ordenação"}</button>
      <div className="playerSearchActions">
        <button className="uiButton uiButtonPrimary" type="submit" disabled={pending}>{en ? "Search players" : "Buscar jogadores"}</button>
        <Link className="uiButton uiButtonSecondary" href={context === "REAL" ? `${path}?membershipContext=REAL` : path}
          onClick={event => {
            event.currentTarget.closest("form")?.reset()
            setLeague("")
            setClub("")
            setSelectedLeague(null); setSelectedClub(null); setReset(value => value + 1)
          }}>{en ? "Clear" : "Limpar"}</Link>
      </div>
    </form>
    <div className="catalogActiveFilters" aria-label={en ? 'Active filters' : 'Filtros ativos'}>
      {Object.entries(applied).filter(([key, value]) => value !== undefined && !['page', 'pageSize', 'sort', 'membershipContext', 'economicContext', 'fcIqLevel', 'playStyleLevel'].includes(key)).map(([key, value]) => {
        const labels = filterLabels[key as keyof typeof filterLabels]
        const label = labels ? labels[en ? 1 : 0] : key === 'nationality' ? (en ? 'Nationality' : 'Nacionalidade') : key === 'preferredFoot' ? (en ? 'Preferred foot' : 'Pé preferido') : key === 'nationalTeam' ? (en ? 'National team' : 'Seleção') : key === 'parentClub' ? (en ? 'Parent club' : 'Clube de origem') : key === 'fcIq' ? 'FC IQ' : key === 'playStyle' ? 'PlayStyle' : key === 'position' ? (en ? 'Position' : 'Posição') : key === 'search' ? (en ? 'Search' : 'Busca') : key === 'league' ? (en ? 'League' : 'Liga') : key === 'currentClub' ? (en ? 'Club' : 'Clube') : (en ? 'Status' : 'Situação')
        const shown = key === 'position' ? displayPosition(String(value), locale) : key === 'fcIq' ? roleLabel : key === 'league' ? selectedLeague?.label ?? value : key === 'currentClub' ? selectedClub?.label ?? value : String(value)
        const query = removePlayerCatalogFilter({ ...applied, ...(key === 'fcIq' ? { fcIqLevel: undefined } : key === 'playStyle' ? { playStyleLevel: undefined } : {}) }, key as keyof GetPlayersParams)
        return <Link key={key} prefetch={false} href={query ? path + '?' + query : path} aria-label={(en ? 'Remove ' : 'Remover ') + label + ': ' + shown}>{label}: {shown} ×</Link>
      })}
    </div>
    <div className="playersResultsSummary" role="status"><strong>{(total ?? playerCount).toLocaleString(en ? 'en-GB' : 'pt-BR')}</strong> {t(locale, (total ?? playerCount) === 1 ? 'jogador encontrado' : 'jogadores encontrados')}</div>
    <SavedSearches locale={locale} query={playerCatalogQuery({ ...applied, membershipContext: context })} />
    {playerCount > 0 ? <>{children}</>
      : <p className="playersEmpty">{t(locale, "Nenhum jogador encontrado")}</p>}
  </>
}
