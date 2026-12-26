"use client"

import { useState, useTransition, type FormEvent, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { localizedHref, t, type Locale } from "../../lib/i18n"
import { displayPosition } from "../../lib/i18n/presentation"
import { FC_IQ_CODES, type FcIqFilterLevel } from "../../lib/fcIq"
import { englishFcIqRole } from "../../lib/i18n/fcIq"
import SavedSearches from "./SavedSearches"
import { relatedPlayersHref } from "../../lib/connectedNavigation"
import { PLAYER_SEARCH_POSITIONS, PLAYER_SEARCH_SORTS, playerCatalogQuery, type GetPlayersParams } from "../../lib/playerCatalogParams"
import CatalogOptionPicker from './CatalogOptionPicker'
import type { SearchOption } from '../../services/playerSearchOptions.server'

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

export default function PlayersSearch({ locale = "pt", applied = {}, leagues = [], clubs = [], optionSeed, revision, playerCount, children }: {
  locale?: Locale
  applied?: GetPlayersParams
  leagues?: LeagueOption[]
  clubs?: ClubOption[]
  optionSeed?: { league: SearchOption | null; club: SearchOption | null }
  revision?: string | null
  playerCount: number
  children?: ReactNode
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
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
    <form action={path} method="get" className="playerSearchForm" onSubmit={submit} aria-busy={pending}>
      {role && <input type="hidden" name="fcIq" value={applied.fcIq} />}
      {applied.fcIqLevel && <input type="hidden" name="fcIqLevel" value={applied.fcIqLevel} />}
      {applied.playStyle && <input type="hidden" name="playStyle" value={applied.playStyle} />}
      {applied.playStyleLevel && <input type="hidden" name="playStyleLevel" value={applied.playStyleLevel} />}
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
      <label className="playerSearchField">{en ? "Status" : "Situação"}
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
      <label className="playerSearchField">{t(locale, "Liga")}
        <CatalogOptionPicker key={`league:${context}:${reset}`} name="league" label={t(locale, 'Liga')} placeholder={t(locale, 'Todas as ligas')}
          locale={locale} context={context} kind="leagues" value={league} selected={selectedLeague} revision={revision}
          onChange={(next, option) => { setLeague(next); setSelectedLeague(option ?? null); if (next && selectedClub?.league !== next) { setClub(''); setSelectedClub(null) } }} />
      </label>
      <label className="playerSearchField">{en ? "Club" : "Clube"}
        <CatalogOptionPicker key={`club:${context}:${league}:${reset}`} name="currentClub" label={en ? 'Club' : 'Clube'} placeholder={en ? 'All clubs' : 'Todos os clubes'}
          locale={locale} context={context} kind="clubs" value={club} selected={selectedClub} league={league} revision={revision}
          onChange={(next, option) => { setClub(next); setSelectedClub(option ?? null) }} />
      </label>
      <label className="playerSearchField">{t(locale, "Ordenar por")}
        <select id="sortBy" name="sort" defaultValue={sort}>
          {PLAYER_SEARCH_SORTS.map(value => {
            const field = value.split("-")[0] as keyof typeof sortLabels
            return <option key={value} value={value}>{sortLabels[field][en ? 1 : 0]} {value.endsWith("-asc") ? "↑" : "↓"}</option>
          })}
        </select>
      </label>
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
    {roleLabel && <div className="playerSearchAppliedRole">
      <Link href={relatedPlayersHref(locale, { ...applied, fcIq: undefined, fcIqLevel: undefined, page: 1 })}
        aria-label={(en ? "Remove FC IQ filter: " : "Remover filtro FC IQ: ") + roleLabel}>
        FC IQ · {roleLabel} <span aria-hidden="true">×</span>
      </Link>
    </div>}
    <SavedSearches locale={locale} query={playerCatalogQuery({ ...applied, membershipContext: context })} />
    {playerCount > 0 ? <div className="playersPageGrid">{children}</div>
      : <p className="playersEmpty">{t(locale, "Nenhum jogador encontrado")}</p>}
  </>
}
