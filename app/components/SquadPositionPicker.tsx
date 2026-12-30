"use client"
import Link from "next/link"
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react"
import type { Locale } from "../../lib/i18n"
import { displayPosition } from "../../lib/i18n/presentation"
import { playerProfileHref } from "../../lib/connectedNavigation"
import { PLAYER_SEARCH_POSITIONS } from "../../lib/playerCatalogParams"
import type { SquadMember } from "../../lib/squadPlanning"
import type { ScoutContext } from "../../lib/scoutWorkspace"
import SquadCandidateCard from "./SquadCandidateCard"
import CatalogViews from "./CatalogViews"
import PlayerImage from "./PlayerImage"
import styles from "./SquadPositionPicker.module.css"

type Filters = { q: string; position: string; maxAge: string; minOverall: string; currentClub: string; league: string; free: string; sort: string }
const positionNames: Record<string, [string, string]> = {
  GOL: ["goleiro", "goalkeeper"], LD: ["lateral direito", "right back"], LE: ["lateral esquerdo", "left back"],
  ZAG: ["zagueiro", "centre back"], VOL: ["volante", "defensive midfielder"], MC: ["meia central", "central midfielder"],
  MEI: ["meia ofensivo", "attacking midfielder"], MD: ["meia direita", "right midfielder"], ME: ["meia esquerda", "left midfielder"],
  PD: ["ponta direita", "right winger"], PE: ["ponta esquerda", "left winger"], SA: ["segundo atacante", "second striker"], ATA: ["atacante", "striker"],
}
const initialFilters = (position: string, q = ""): Filters => ({ q, position, maxAge: "", minOverall: "", currentClub: "", league: "", free: "0", sort: "overall-desc" })

export default function SquadPositionPicker({ locale, context = "GAME", position, initialQuery = "", onQueryChange, players, currentSlug, loading = false, blocked, full, roster, select, close }: {
  locale: Locale; context?: ScoutContext; position?: string; initialQuery?: string; onQueryChange?: (query: string) => void; players: SquadMember[]; currentSlug?: string; loading?: boolean;
  blocked: string[]; full: boolean; roster: string[]; select: (slug: string) => void; close: () => void
}) {
  const en = locale === "en", dialog = useRef<HTMLDialogElement>(null)
  const [source, setSource] = useState<"auto" | "roster" | "catalog">(position ? "auto" : "catalog")
  const [more, setMore] = useState(false), [optionsRetry, setOptionsRetry] = useState(0)
  const [options, setOptions] = useState<{ key: string; clubs: { id: string; name: string; league: string }[]; leagues: { slug: string; name: string }[]; error: boolean }>()
  const optionsKey = context + ":" + optionsRetry
  const catalog = source === "catalog" || source === "auto" && !loading && players.length === 0
  const [draft, setDraft] = useState(() => initialFilters(position ?? "", initialQuery)), [filters, setFilters] = useState(() => initialFilters(position ?? "", initialQuery))
  const [page, setPage] = useState(1), [retry, setRetry] = useState(0)
  const [candidate, setCandidate] = useState(() => players.find(player => player.slug === currentSlug))
  const [response, setResponse] = useState<{ key: string; players: SquadMember[]; pages: number; error: boolean }>({ key: "", players: [], pages: 1, error: false })
  const requestKey = new URLSearchParams({ ...filters, locale, context, page: String(page), retry: String(retry) }).toString()
  const busy = catalog && response.key !== requestKey, error = catalog && !busy && response.error
  const visible = catalog ? response.players : players
  const canAssign = !!candidate && !blocked.includes(candidate.slug) && (!full || roster.includes(candidate.slug)) && (!loading || catalog) && !busy && !error
  useEffect(() => {
    const node = dialog.current, trigger = document.activeElement
    node?.showModal()
    return () => { node?.close(); if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus() }
  }, [])
  useEffect(() => {
    if (!catalog) return
    const controller = new AbortController(), query = new URLSearchParams(requestKey)
    query.delete("retry")
    fetch("/api/squads/search?" + query, { signal: controller.signal, cache: "no-store" })
      .then(async result => {
        if (!result.ok) throw Error("SEARCH_FAILED")
        const data = await result.json()
        if (!Array.isArray(data.players) || !Number.isSafeInteger(data.totalPages)) throw Error("SEARCH_INVALID")
        if (!controller.signal.aborted) setResponse({ key: requestKey, players: data.players, pages: data.totalPages, error: false })
      }).catch(() => {
        if (!controller.signal.aborted) setResponse(previous => ({ ...previous, key: requestKey, error: true }))
      })
    return () => controller.abort()
  }, [catalog, requestKey])
  useEffect(() => {
    if (!catalog || !more || options?.key === optionsKey) return
    const controller = new AbortController()
    fetch("/api/squads/search?" + new URLSearchParams({ options: "1", locale, context }), { signal: controller.signal, cache: "no-store" })
      .then(async result => {
        if (!result.ok) throw Error("FILTERS_FAILED")
        const data = await result.json()
        if (!Array.isArray(data.clubs) || !Array.isArray(data.leagues)) throw Error("FILTERS_INVALID")
        if (!controller.signal.aborted) setOptions({ key: optionsKey, clubs: data.clubs, leagues: data.leagues, error: false })
      }).catch(() => { if (!controller.signal.aborted) setOptions({ key: optionsKey, clubs: [], leagues: [], error: true }) })
    return () => controller.abort()
  }, [catalog, more, options?.key, optionsKey, context, locale])
  function apply(next: Filters) { onQueryChange?.(next.q); setDraft(next); setFilters(next); setPage(1) }
  function search(event: FormEvent<HTMLFormElement>) { event.preventDefault(); apply({ ...draft, q: draft.q.trim().slice(0, 120) }) }
  function change(key: keyof Filters, value: string) { if (key === "q") onQueryChange?.(value); setDraft(previous => ({ ...previous, [key]: value })) }
  function trapFocus(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== "Tab") return
    const controls = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), summary, [tabindex]:not([tabindex="-1"])')]
      .filter(node => node.getClientRects().length > 0)
    const first = controls[0], last = controls.at(-1)
    if (event.shiftKey && document.activeElement === first || !event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      const target = event.shiftKey ? last : first
      target?.focus()
    }
  }
  const labels: Record<keyof Filters, string> = { q: en ? "Search" : "Busca", position: en ? "Position" : "Posição", maxAge: en ? "Maximum age" : "Idade máxima",
    minOverall: en ? "Minimum OVR" : "OVR mínimo", currentClub: en ? "Club" : "Clube", league: en ? "League" : "Liga", free: en ? "Free agents" : "Agentes livres", sort: en ? "Sort" : "Ordenação" }
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="squad-position-title" onKeyDown={trapFocus} onCancel={event => { event.preventDefault(); close() }}>
    <header className={styles.header}><div><h2 id="squad-position-title">{position ? <>{en ? "Choose " : "Escolher "}{positionNames[position]?.[en ? 1 : 0] ?? displayPosition(position, locale)} · {displayPosition(position, locale)}</> : en ? "Add players" : "Adicionar jogadores"}</h2>
      <small>{context === "REAL" ? (en ? "Real Life" : "Vida real") : "EA FC"} · {position ? (en ? "Destination position stays unchanged" : "A posição de destino permanece a mesma") : (en ? "Add to the squad without replacing a starter" : "Adicione ao elenco sem substituir um titular")}</small></div>
      <button type="button" className="uiButton uiButtonSecondary" onClick={close}>{en ? "Close" : "Fechar"}</button></header>
    <div className={styles.body}>
      {position && <div className={styles.sources} role="group" aria-label={en ? "Player source" : "Origem dos jogadores"}>
        <button type="button" className="uiButton uiButtonSecondary" aria-pressed={!catalog} onClick={() => setSource("roster")}>{en ? "My squad" : "Meu elenco"} ({players.length})</button>
        <button type="button" className="uiButton uiButtonSecondary" aria-pressed={catalog} onClick={() => setSource("catalog")}>{en ? "Search catalogue" : "Buscar no catálogo"}</button>
      </div>}
      {catalog && <form className={styles.search} onSubmit={search}>
        <div className={styles.searchRow}><label><span>{en ? "Player name, club or nationality" : "Nome do jogador, clube ou nacionalidade"}</span><input type="search" name="q" value={draft.q} onChange={event => change("q", event.target.value)} maxLength={120} placeholder={en ? "Find a player…" : "Encontre um jogador…"} /></label>
          <button className="uiButton uiButtonPrimary">{en ? "Search" : "Buscar"}</button></div>
        <div className={styles.filters}>
          <label>{labels.position}<select value={draft.position} onChange={event => change("position", event.target.value)}><option value="">{en ? "All positions" : "Todas as posições"}</option>{PLAYER_SEARCH_POSITIONS.map(value => <option key={value} value={value}>{displayPosition(value, locale)}</option>)}</select></label>
          <label>{labels.sort}<select value={draft.sort} onChange={event => change("sort", event.target.value)}>
            <option value="overall-desc">{en ? "Highest OVR" : "Maior OVR"}</option><option value="overall-asc">{en ? "Lowest OVR" : "Menor OVR"}</option>
            <option value="age-asc">{en ? "Youngest" : "Mais jovens"}</option><option value="age-desc">{en ? "Oldest" : "Mais velhos"}</option><option value="name-asc">{en ? "Name A–Z" : "Nome A–Z"}</option></select></label>
          <details className={styles.more} onToggle={event => setMore(event.currentTarget.open)}><summary>{en ? "More filters" : "Mais filtros"}</summary><div className={styles.filters}>
            <label>{labels.maxAge}<input type="number" min="0" max="120" value={draft.maxAge} onChange={event => change("maxAge", event.target.value)} /></label>
            <label>{labels.minOverall}<input type="number" min="0" max="99" value={draft.minOverall} onChange={event => change("minOverall", event.target.value)} /></label>
            <label>{labels.currentClub}<select value={draft.currentClub} onChange={event => change("currentClub", event.target.value)}><option value="">{en ? "All clubs" : "Todos os clubes"}</option>{options?.clubs.filter(club => !draft.league || club.league === draft.league).map(club => <option key={club.id} value={club.id}>{club.name}</option>)}</select></label>
            <label>{labels.league}<select className="competitionName" value={draft.league} onChange={event => { change("league", event.target.value); change("currentClub", "") }}><option value="">{en ? "All leagues" : "Todas as ligas"}</option>{options?.leagues.map(league => <option key={league.slug} value={league.slug}>{league.name}</option>)}</select></label>
            <label className={styles.checkbox}><input type="checkbox" checked={draft.free === "1"} onChange={event => change("free", event.target.checked ? "1" : "0")} />{labels.free}</label>
          </div>{more && options?.key !== optionsKey && <p role="status">{en ? "Loading filters…" : "Carregando filtros…"}</p>}{options?.key === optionsKey && options.error && <p role="alert">{en ? "Could not load club and league filters." : "Não foi possível carregar clubes e ligas."} <button type="button" onClick={() => setOptionsRetry(value => value + 1)}>{en ? "Try again" : "Tentar novamente"}</button></p>}</details>
        </div>
        <div className={styles.applied} aria-label={en ? "Active filters" : "Filtros ativos"}>{(Object.keys(filters) as (keyof Filters)[]).filter(key => filters[key] && key !== "sort" && !(key === "free" && filters.free === "0")).map(key =>
          <button className={key === "league" ? "competitionName" : undefined} key={key} type="button" onClick={() => apply({ ...filters, [key]: key === "free" ? "0" : "" })} aria-label={(en ? "Remove " : "Remover ") + labels[key]}>{labels[key]}: {key === "position" ? displayPosition(filters[key], locale) : key === "free" ? (en ? "Yes" : "Sim") : key === "currentClub" ? options?.clubs.find(club => club.id === filters[key])?.name ?? filters[key] : key === "league" ? options?.leagues.find(league => league.slug === filters[key])?.name ?? filters[key] : filters[key]} ×</button>)}
          <button type="button" onClick={() => apply(initialFilters(""))}>{en ? "Clear filters" : "Limpar filtros"}</button></div>
      </form>}
      <section className={styles.results} aria-label={en ? "Candidates" : "Candidatos"} aria-busy={catalog ? busy : loading}>
        {(busy || !catalog && loading) && <p role="status">{en ? "Loading players…" : "Carregando jogadores…"}</p>}
        {error && <div role="alert"><p>{en ? "Could not search. Your squad is unchanged." : "Não foi possível buscar. Seu elenco não foi alterado."}</p><button type="button" className="uiButton uiButtonSecondary" onClick={() => setRetry(value => value + 1)}>{en ? "Try again" : "Tentar novamente"}</button></div>}
        {!busy && !error && !(!catalog && loading) && !visible.length && <div role="status"><p>{en ? "No players found." : "Nenhum jogador encontrado."}</p>
          {catalog ? <button type="button" className="uiButton uiButtonSecondary" onClick={() => apply(initialFilters(""))}>{en ? "Clear filters" : "Limpar filtros"}</button> : <button type="button" className="uiButton uiButtonSecondary" onClick={() => setSource("catalog")}>{en ? "Search catalogue" : "Buscar no catálogo"}</button>}</div>}
        <CatalogViews locale={locale} configurableColumns={false} cardsClassName={styles.grid} cards={<>{visible.map(player => <div key={player.slug} className={styles.choice}>
          <SquadCandidateCard player={player} locale={locale} disabled={busy || !!error || blocked.includes(player.slug) || full && !roster.includes(player.slug)} selected={player.slug === candidate?.slug} inspect={() => setCandidate(player)} />
          <Link className={styles.profileLink} href={playerProfileHref(locale, player.slug, undefined, context === "REAL" ? "real" : "ea")} target="_blank" rel="noopener noreferrer" prefetch={false}>{en ? "Open profile" : "Abrir perfil"} ↗</Link>
        </div>)}</>} list={<table className="catalogTable"><thead><tr>
          <th scope="col">{en ? 'Player' : 'Jogador'}</th><th scope="col">{en ? 'Positions' : 'Posições'}</th><th scope="col">OVR</th><th scope="col">{en ? 'Potential' : 'Potencial'}</th><th scope="col">{en ? 'Actions' : 'Ações'}</th>
        </tr></thead><tbody>{visible.map(player => <tr key={player.slug}>
          <th scope="row"><Link className="catalogRowIdentity" href={playerProfileHref(locale, player.slug, undefined, context === 'REAL' ? 'real' : 'ea')} target="_blank" rel="noopener noreferrer" prefetch={false}>
            <PlayerImage locale={locale} src={player.image} alt={player.name} width={36} height={36} /><span>{player.name}</span></Link></th>
          <td>{[...new Set([player.position, ...(player.secondaryPositions ?? [])])].map(value => displayPosition(value, locale)).join(' · ')}</td>
          <td>{player.baseOverall ?? '—'}</td><td>{player.potential ?? '—'}</td><td><button type="button" className="uiButton" aria-pressed={player.slug === candidate?.slug}
            disabled={busy || !!error || blocked.includes(player.slug) || full && !roster.includes(player.slug)} onClick={() => setCandidate(player)}>{en ? 'Select candidate' : 'Selecionar candidato'}</button></td>
        </tr>)}</tbody></table>} />
        {catalog && response.pages > 1 && <nav className={styles.pagination} aria-label={en ? "Result pages" : "Páginas de resultados"}>
          <button type="button" className="uiButton uiButtonSecondary" disabled={busy || page <= 1} onClick={() => setPage(value => value - 1)}>{en ? "Previous" : "Anterior"}</button><span>{page}/{response.pages}</span>
          <button type="button" className="uiButton uiButtonSecondary" disabled={busy || page >= response.pages} onClick={() => setPage(value => value + 1)}>{en ? "Next" : "Próxima"}</button></nav>}
      </section>
    </div>
    <footer className={styles.footer}><p role="status">{candidate ? (en ? "Selected: " : "Selecionado: ") + candidate.name : position ? (en ? "Choose a candidate, then assign." : "Escolha um candidato e depois confirme a escalação.") : (en ? "Choose a candidate, then confirm the addition." : "Escolha um candidato e depois confirme a adição.")}</p>
      <div><button type="button" className="uiButton uiButtonSecondary" onClick={close}>{en ? "Cancel" : "Cancelar"}</button><button type="button" className="uiButton uiButtonPrimary" disabled={!canAssign} onClick={() => candidate && select(candidate.slug)}>{candidate ? (position ? (en ? "Assign " : "Escalar ") : (en ? "Add " : "Adicionar ")) + candidate.name : position ? (en ? "Assign selected player" : "Escalar selecionado") : (en ? "Add selected player" : "Adicionar selecionado")}</button></div></footer>
  </dialog>
}
