"use client"

import { useState, useTransition, type FormEvent, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { localizedHref, t, type Locale } from "../../lib/i18n"
import { displayPosition } from "../../lib/i18n/presentation"
import { PLAYER_SEARCH_POSITIONS, PLAYER_SEARCH_SORTS, playerCatalogQuery, type GetPlayersParams } from "../../lib/playerCatalogParams"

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

export default function PlayersSearch({ locale = "pt", applied = {}, leagues, clubs = [], playerCount, children }: {
  locale?: Locale
  applied?: GetPlayersParams
  leagues: LeagueOption[]
  clubs?: ClubOption[]
  playerCount: number
  children?: ReactNode
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [league, setLeague] = useState(applied.league ?? "")
  const [club, setClub] = useState(applied.currentClub ?? "")
  const en = locale === "en"
  const path = localizedHref(locale, "/jogadores")
  const context = applied.membershipContext ?? "GAME"
  const sort = PLAYER_SEARCH_SORTS.find(value => value === applied.sort) ?? "overall-desc"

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
        <select name="league" value={league} onChange={event => {
          const next = event.currentTarget.value
          setLeague(next)
          if (next && !clubs.some(option => option.id === club && option.league === next)) setClub("")
        }}>
          <option value="">{t(locale, "Todas as ligas")}</option>
          {leagues.map(option => <option key={option.id} value={option.slug}>{option.name}</option>)}
        </select>
      </label>
      <label className="playerSearchField">{en ? "Club" : "Clube"}
        <select name="currentClub" value={club} onChange={event => setClub(event.currentTarget.value)}>
          <option value="">{en ? "All clubs" : "Todos os clubes"}</option>
          {clubs.filter(option => !league || option.league === league).map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
        </select>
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
          }}>{en ? "Clear" : "Limpar"}</Link>
      </div>
    </form>
    {playerCount > 0 ? <div className="playersPageGrid">{children}</div>
      : <p className="playersEmpty">{t(locale, "Nenhum jogador encontrado")}</p>}
  </>
}
