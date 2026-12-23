"use client"

import Link from "next/link"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { localizedHref, type Locale } from "../../lib/i18n"
import { displayPosition } from "../../lib/i18n/presentation"
import { playerProfileHref } from "../../lib/connectedNavigation"
import { SQUAD_FORMATIONS, SQUAD_LIMIT, SQUAD_PLAYER_LIMIT, fitsSquadPosition, squadSlots, type SquadCommand, type SquadFormation } from "../../lib/squadBuilder"
import { resumeWorkspaceArea, type ScoutContext } from "../../lib/scoutWorkspace"
import type { SelectedPlayer } from "../../types/playerSelection"
import { formatCompactCurrency } from "../../utils/formatCurrency"
import { confirmedEconomicFreeAgent } from "../../lib/publicEconomicOverlay"
import { scoutWorkspace, useScoutWorkspace } from "./useScoutWorkspace"
import { usePlayerSelections } from "./usePlayerSelections"
import PlayerImage from "./PlayerImage"
import PlayerActions from "./PlayerActions"

type Result = { slug: string; name: string; position: string; baseOverall: number; club: string | null }

export default function SquadsView({ locale, context, requested, players, results }: {
  locale: Locale; context: ScoutContext; requested: string[]; players: SelectedPlayer[]; results: Result[]
}) {
  const en = locale === "en"
  const router = useRouter()
  const params = useSearchParams()
  const workspace = useScoutWorkspace()
  const favorites = usePlayerSelections("favorites")
  const squads = workspace.squads.filter(squad => squad.context === context)
  const active = squads.find(squad => squad.id === params.get("squad")) ?? squads[0]
  const [selectedSlot, setSelectedSlot] = useState<{ key: string; id: string }>()
  const [selectedPlayer, setSelectedPlayer] = useState("")
  const [message, setMessage] = useState("")
  const searchInput = useRef<HTMLInputElement>(null)
  const selectionKey = active?.id + ":" + active?.formation
  // Slot choices are local interactions. Saved formations and player identities
  // remain in the shared workspace, while current catalogue data comes from SSR.
  const currentSlot = selectedSlot?.key === selectionKey ? selectedSlot.id : undefined
  const target = new URLSearchParams({ context })
  if (active) {
    target.set("squad", active.id)
    if (active.players.length) target.set("players", active.players.join(","))
  }
  const q = params.get("q")?.trim().slice(0, 120)
  if (q) target.set("q", q)
  const href = localizedHref(locale, "/elencos?" + target)
  const inSync = requested.join(",") === (active?.players.join(",") ?? "") && (!active || params.get("squad") === active.id)
  useEffect(() => {
    if (favorites.ready && !inSync) router.replace(href, { scroll: false })
  }, [favorites.ready, inSync, href, router])
  function navigate(id?: string, nextContext = context) {
    if (nextContext !== context) {
      router.push(localizedHref(locale, resumeWorkspaceArea({ ...workspace, context: nextContext }, "/elencos")), { scroll: false })
      return
    }
    const next = new URLSearchParams({ context: nextContext })
    if (id) next.set("squad", id)
    router.push(localizedHref(locale, "/elencos?" + next), { scroll: false })
  }
  function execute(command: SquadCommand) {
    if (!active) return
    scoutWorkspace.updateSquad(active.id, command)
    setMessage(scoutWorkspace.isPersistent() ? (en ? "Squad saved." : "Elenco salvo.") :
      (en ? "Saved for this session. Browser storage is unavailable." : "Salvo nesta sessão. O armazenamento do navegador está indisponível."))
  }
  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const name = new FormData(form).get("name")
    if (typeof name !== "string" || !name.trim()) return
    const id = crypto.randomUUID()
    scoutWorkspace.createSquad(id, name, context)
    form.reset()
    navigate(id)
  }
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const query = new FormData(event.currentTarget).get("q")
    const next = new URLSearchParams(target)
    next.delete("q")
    if (typeof query === "string" && query.trim()) next.set("q", query.trim().slice(0, 120))
    router.replace(localizedHref(locale, "/elencos?" + next), { scroll: false })
  }
  function chooseSlot(slot: string) {
    setSelectedSlot({ key: selectionKey, id: slot })
    setSelectedPlayer(active?.lineup[slot] ?? "")
    searchInput.current?.focus({ preventScroll: true })
  }
  const bySlug = new Map(players.map(player => [player.slug, player]))
  const visiblePlayers = active?.players.flatMap(slug => bySlug.get(slug) ? [bySlug.get(slug)!] : []) ?? []
  const starters = active ? Object.values(active.lineup) : []
  const startingPlayers = starters.flatMap(slug => bySlug.get(slug) ? [bySlug.get(slug)!] : [])
  const mean = (values: (number | null)[]) => {
    const valid = values.filter((value): value is number => typeof value === "number" && Number.isFinite(value))
    return valid.length ? (valid.reduce((sum, value) => sum + value, 0) / valid.length).toLocaleString(en ? "en-GB" : "pt-BR", { maximumFractionDigits: 1 }) : "—"
  }
  const position = active && currentSlot ? squadSlots(active.formation).flat().find(slot => slot.id === currentSlot)?.position : undefined
  return <>
    <nav className="comparisonTabs" aria-label={en ? "Context" : "Contexto"}>
      {(["GAME", "REAL"] as const).map(option => <button className="uiButton uiButtonSecondary" type="button" key={option}
        aria-pressed={context === option} onClick={() => navigate(undefined, option)}>{option === "GAME" ? "EA FC 27" : en ? "Real life" : "Vida real"}</button>)}
    </nav>
    {!favorites.ready ? <p role="status">{en ? "Loading squads…" : "Carregando elencos…"}</p> : <>
      <div className="squadToolbar">
        {!!squads.length && <label>{en ? "Squad" : "Elenco"}<select value={active?.id ?? ""} onChange={event => navigate(event.target.value)}>
          {squads.map(squad => <option value={squad.id} key={squad.id}>{squad.name}</option>)}
        </select></label>}
        {workspace.squads.length < SQUAD_LIMIT && <form className="scoutInlineForm" onSubmit={create}>
          <label className="srOnly" htmlFor="squad-name">{en ? "New squad name" : "Nome do novo elenco"}</label>
          <input id="squad-name" name="name" placeholder={en ? "Squad name" : "Nome do elenco"} required maxLength={64} />
          <button className="uiButton uiButtonPrimary">{en ? "Create squad" : "Criar elenco"}</button>
        </form>}
      </div>
      {active && <>
        <div className="squadToolbar">
          <h2>{active.name}</h2>
          <label>{en ? "Formation" : "Formação"}<select value={active.formation} onChange={event => execute({ type: "formation", formation: event.target.value as SquadFormation })}>
            {Object.keys(SQUAD_FORMATIONS).map(formation => <option key={formation}>{formation}</option>)}
          </select></label>
          <button className="uiButton uiButtonSecondary" type="button" disabled={!inSync || !visiblePlayers.length}
            onClick={() => execute({ type: "arrange", players: visiblePlayers })}>{en ? "Arrange by position" : "Organizar por posição"}</button>
          <details className="scoutDisclosure"><summary>{en ? "Manage squad" : "Gerenciar elenco"}</summary>
            <form className="scoutInlineForm" key={active.id} onSubmit={event => {
              event.preventDefault()
              const name = new FormData(event.currentTarget).get("name")
              if (typeof name === "string") execute({ type: "rename", name })
            }}>
              <label className="srOnly" htmlFor="rename-squad">{en ? "Squad name" : "Nome do elenco"}</label>
              <input id="rename-squad" name="name" defaultValue={active.name} maxLength={64} required />
              <button className="uiButton uiButtonSecondary">{en ? "Rename" : "Renomear"}</button>
            </form>
            <div className="scoutInlineForm">
              <button className="uiButton uiButtonSecondary" type="button" disabled={workspace.squads.length >= SQUAD_LIMIT} onClick={() => {
                const id = crypto.randomUUID()
                scoutWorkspace.createSquad(id, active.name + (en ? " copy" : " cópia"), context, active)
                navigate(id)
              }}>{en ? "Duplicate" : "Duplicar"}</button>
              <button className="uiButton uiButtonSecondary" type="button" onClick={() => {
                if (window.confirm(en ? `Delete ${active.name}?` : `Excluir ${active.name}?`)) { scoutWorkspace.removeSquad(active.id); navigate() }
              }}>{en ? "Delete squad" : "Excluir elenco"}</button>
            </div>
          </details>
        </div>
        <dl className="squadMetrics">
          <div><dt>{en ? "Players" : "Jogadores"}</dt><dd>{active.players.length}/{SQUAD_PLAYER_LIMIT}</dd></div>
          <div><dt>{en ? "Starting XI" : "Titulares"}</dt><dd>{starters.length}/11</dd></div>
          <div><dt>{en ? "Starting OVR" : "OVR titular"}</dt><dd>{mean(startingPlayers.map(player => player.baseOverall))}</dd></div>
          <div><dt>{en ? "Potential" : "Potencial"}</dt><dd>{mean(startingPlayers.map(player => player.potential))}</dd></div>
          <div><dt>{en ? "Average age" : "Idade média"}</dt><dd>{mean(visiblePlayers.map(player => player.age))}</dd></div>
        </dl>
        <div className="squadBuilderGrid" aria-busy={!inSync}>
          <section className="squadPitch" aria-label={en ? "Starting lineup" : "Escalação titular"}>
            {squadSlots(active.formation).map((row, index) => <div className="squadPitchRow" key={index}>
              {row.map(slot => {
                const slug = active.lineup[slot.id]
                const player = bySlug.get(slug)
                return <article key={slot.id} className="squadPitchSlot" data-selected={slot.id === currentSlot}>
                  <button type="button" className="squadSlotButton" aria-pressed={slot.id === currentSlot}
                    aria-label={displayPosition(slot.position, locale) + " · " + (player?.name ?? (slug ? (en ? "Unavailable" : "Indisponível") : en ? "Choose player" : "Escolher jogador"))}
                    onClick={() => chooseSlot(slot.id)}>
                    <span>{displayPosition(slot.position, locale)}</span>
                    {player ? <><PlayerImage locale={locale} src={player.image} alt={player.name} width={52} height={52} className="squadPortrait" fallbackClassName="squadPortrait" /><strong>{player.baseOverall}</strong></> : <span className="squadEmptySlot">+</span>}
                  </button>
                  {player ? <Link href={playerProfileHref(locale, player.slug, undefined, context === "REAL" ? "real" : "ea")} prefetch={false}>{player.name}</Link>
                    : slug ? <span>{en ? "Unavailable" : "Indisponível"}</span> : null}
                  {player && !fitsSquadPosition(player, slot.position) && <span className="squadMismatch">{en ? "Out of position" : "Fora de posição"}</span>}
                </article>
              })}
            </div>)}
          </section>
          <section className="squadPicker" aria-label={en ? "Choose players" : "Escolher jogadores"}>
            <h3>{position ? displayPosition(position, locale) : en ? "Add players" : "Adicionar jogadores"}</h3>
            {currentSlot && <div className="scoutInlineForm">
              <label>{en ? "Squad player" : "Jogador do elenco"}<select value={selectedPlayer} onChange={event => setSelectedPlayer(event.target.value)}>
                <option value="">{en ? "Select" : "Selecionar"}</option>
                {visiblePlayers.map(player => <option key={player.slug} value={player.slug}>{player.name} · {displayPosition(player.position, locale)}</option>)}
              </select></label>
              <button type="button" className="uiButton uiButtonPrimary" disabled={!selectedPlayer} onClick={() => execute({ type: "assign", slug: selectedPlayer, slot: currentSlot })}>{en ? "Assign" : "Escalar"}</button>
              {active.lineup[currentSlot] && <button type="button" className="uiButton uiButtonSecondary" onClick={() => execute({ type: "assign", slug: active.lineup[currentSlot] })}>{en ? "To reserves" : "Mover à reserva"}</button>}
            </div>}
            <form className="scoutInlineForm" onSubmit={search}>
              <label className="srOnly" htmlFor="squad-search">{en ? "Player, club or nationality" : "Jogador, clube ou nacionalidade"}</label>
              <input ref={searchInput} id="squad-search" name="q" type="search" defaultValue={q ?? ""} minLength={2} maxLength={120} placeholder={en ? "Player, club or nationality" : "Jogador, clube ou nacionalidade"} />
              <button className="uiButton uiButtonSecondary">{en ? "Search" : "Buscar"}</button>
            </form>
            {results.length > 0 && <ul className="squadSearchResults">{results.map(player => <li key={player.slug}>
              <div><Link prefetch={false} href={playerProfileHref(locale, player.slug, undefined, context === "REAL" ? "real" : "ea")}>{player.name}</Link><small>{displayPosition(player.position, locale)} · {player.baseOverall}{player.club ? " · " + player.club : ""}</small></div>
              <button className="uiButton uiButtonSecondary" type="button" disabled={!active.players.includes(player.slug) && active.players.length >= SQUAD_PLAYER_LIMIT}
                onClick={() => execute({ type: "add", slug: player.slug, slot: currentSlot })}>{currentSlot ? (en ? "Assign" : "Escalar") : active.players.includes(player.slug) ? "✓" : (en ? "Add" : "Adicionar")}</button>
            </li>)}</ul>}
            {q && !results.length && <p role="status">{en ? "No players found." : "Nenhum jogador encontrado."}</p>}
            <div className="scoutInlineForm">
              <Link className="uiButton uiButtonSecondary" href={localizedHref(locale, "/jogadores?membershipContext=" + context)} prefetch={false}>{en ? "Explore players" : "Explorar jogadores"}</Link>
              <button className="uiButton uiButtonSecondary" type="button" disabled={!favorites.slugs.length || active.players.length >= SQUAD_PLAYER_LIMIT}
                onClick={() => execute({ type: "import", players: favorites.slugs })}>{en ? "Add favorites" : "Adicionar favoritos"}</button>
            </div>
          </section>
        </div>
        <section className="squadRoster"><h3>{en ? "Players" : "Jogadores"}</h3>
          {!active.players.length && <p>{en ? "Empty squad" : "Elenco vazio"}</p>}
          {!inSync && <p role="status">{en ? "Updating players…" : "Atualizando jogadores…"}</p>}
          <ul className="squadRosterList">{active.players.map(slug => {
            const player = bySlug.get(slug)
            return <li key={slug}>
              <div className="squadRosterIdentity">{player && <PlayerImage locale={locale} src={player.image} alt={player.name} width={44} height={44} className="squadPortrait" fallbackClassName="squadPortrait" />}
                <div>{player ? <Link prefetch={false} href={playerProfileHref(locale, slug, undefined, context === "REAL" ? "real" : "ea")}>{player.name}</Link> : <span>{slug}</span>}
                  <small>{player ? [displayPosition(player.position, locale), player.club, starters.includes(slug) ? (en ? "Starter" : "Titular") : (en ? "Reserve" : "Reserva")].filter(Boolean).join(" · ") : en ? "Unavailable" : "Indisponível"}</small></div>
              </div>
              {player && <div className="squadRosterValues"><span>OVR {player.baseOverall}</span><span>{formatCompactCurrency(confirmedEconomicFreeAgent(player, context) ? 0 : player.marketValue ?? (context === "GAME" ? player.gameMarketReference?.value : player.reviewedRealMarket?.value) ?? "—", locale)}</span></div>}
              <div>{player && <PlayerActions locale={locale} slug={slug} name={player.name} showLists={false} />}
                <button type="button" className="uiButton uiButtonSecondary" onClick={() => execute({ type: "remove", slug })}>{en ? "Remove" : "Remover"}</button></div>
            </li>
          })}</ul>
        </section>
        {!scoutWorkspace.isPersistent() && <p role="status">{en ? "Saved for this session. Browser storage is unavailable." : "Salvo nesta sessão. O armazenamento do navegador está indisponível."}</p>}
      </>}
      <p className="srOnly" role="status">{message}</p>
    </>}
  </>
}
