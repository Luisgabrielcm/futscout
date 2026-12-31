"use client"

import Link from "next/link"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { localizedHref, type Locale } from "../../lib/i18n"
import { displayPosition } from "../../lib/i18n/presentation"
import { profilePositionFamily } from "../../lib/profileRating"
import { playerProfileHref } from "../../lib/connectedNavigation"
import { createSquadFromClub, squadNeedsReplacementConfirmation, SQUAD_FORMATIONS, SQUAD_LIMIT, SQUAD_PLAYER_LIMIT, fitsSquadPosition, squadSlots, squadRoleOptions, preferredSquadRole, type SquadCommand, type SquadFormation } from "../../lib/squadBuilder"
import { parseWorkspace, type ScoutContext } from "../../lib/scoutWorkspace"
import type { SquadMember } from "../../lib/squadPlanning"
import { isSquadDeparture } from "../../lib/squadPlanning"
import { formatCompactCurrency } from "../../utils/formatCurrency"
import { FC_IQ_CODES } from "../../lib/fcIq"
import { englishFcIqRole, englishFcIqFocus } from "../../lib/i18n/fcIq"
import { compareHref } from "../../lib/comparisonNavigation"
import { scoutWorkspace, useScoutWorkspace } from "./useScoutWorkspace"
import { usePlayerSelections } from "./usePlayerSelections"
import PlayerImage from "./PlayerImage"
import PlayerActions from "./PlayerActions"
import { useSquadMembers } from "./useSquadMembers"
import SquadClubImport from "./SquadClubImport"
import SquadPositionPicker from "./SquadPositionPicker"
import SquadFinance, { SquadPlayerPlan } from "./SquadFinance"
import SquadRosterCard, { SquadRoleBadge, nativeSquadRole } from "./SquadRosterCard"
import SquadAllPlayers from "./SquadAllPlayers"
import SquadRating from "./SquadRating"
import ClubBadge from "./ClubBadge"
import TacticalPitch from './TacticalPitch'

export default function SquadsView({ locale, context, requested, players: initialPlayers }: {
  locale: Locale; context: ScoutContext; requested: string[]; players: SquadMember[]
}) {
  const en = locale === "en"
  const router = useRouter()
  const params = useSearchParams()
  const workspace = useScoutWorkspace()
  const favorites = usePlayerSelections("favorites")
  const squads = workspace.squads.filter(squad => squad.context === context)
  const sourceClubSlugs = [...new Set(squads.flatMap(squad => squad.sourceClub?.slug ? [squad.sourceClub.slug] : []))].sort().join(",")
  const [clubLogos, setClubLogos] = useState<Record<string, string | null>>({})
  const active = squads.find(squad => squad.id === params.get("squad"))
  const members = useSquadMembers(active?.players ?? [], context, locale, initialPlayers, requested, active?.lineupSource?.kind === "NATIVE" ? active.lineupSource.version : undefined)
  const players = members.players
  const [selectedSlot, setSelectedSlot] = useState<{ key: string; id: string }>()
  const [inspectedSlug, setInspectedSlug] = useState("")
  const [inspectedPosition, setInspectedPosition] = useState("")
  const [slotPickerOpen, setSlotPickerOpen] = useState(false)
  const [generalSearch, setGeneralSearch] = useState<{ key: string; query: string }>()
  const [searchDraft, setSearchDraft] = useState(params.get("q") ?? "")
  const [message, setMessage] = useState("")
  const [creating, setCreating] = useState(false)
  const importingFirst = params.get("create") === "club"
  const [showRoles, setShowRoles] = useState(false)
  const [moving, setMoving] = useState<{ key: string; slug: string }>()
  const searchInput = useRef<HTMLInputElement>(null)
  const newSquadButton = useRef<HTMLButtonElement>(null)
  const manageMenu = useRef<HTMLDetailsElement>(null)
  const editorControls = useRef<HTMLDivElement>(null)
  const pageHeading = useRef<HTMLHeadingElement>(null)
  const createInput = useRef<HTMLInputElement>(null)
  const creationCommitted = useRef(false)
  const sidebar = useRef<HTMLElement>(null)
  const lastSlotButton = useRef<HTMLButtonElement | null>(null)
  const selectionKey = active?.id + ":" + active?.formation
  // Slot choices are local interactions. Saved formations and player identities
  // remain in the shared workspace, while current catalogue data comes from SSR.
  const currentSlot = selectedSlot?.key === selectionKey ? selectedSlot.id : undefined
  const movingSlug = moving?.key === selectionKey ? moving.slug : undefined
  const target = new URLSearchParams({ context })
  if (active) {
    target.set("squad", active.id)
  }
  const q = params.get("q")?.trim().slice(0, 120)
  if (q) target.set("q", q)
  const href = localizedHref(locale, "/elencos?" + target)
  const entryHref = localizedHref(locale, "/elencos?context=" + context)
  const canonicalHref = importingFirst ? href + "&create=club" : href
  const routeInSync = params.get("context") === context && (!active || params.get("squad") === active.id) && !params.has("players")
  const inSync = !members.loading && !members.error
  useEffect(() => {
    if (favorites.ready && !routeInSync) router.replace(canonicalHref, { scroll: false })
  }, [favorites.ready, routeInSync, canonicalHref, router])
  useEffect(() => { if (favorites.ready) pageHeading.current?.focus({ preventScroll: true }) }, [favorites.ready, active?.id])
  useEffect(() => { if (creating) createInput.current?.focus() }, [creating])
  useEffect(() => { if (importingFirst) creationCommitted.current = false }, [importingFirst])
  useEffect(() => {
    if (!sourceClubSlugs) return
    const controller = new AbortController()
    const query = new URLSearchParams({ context })
    for (const slug of sourceClubSlugs.split(",")) query.append("logo", slug)
    fetch("/api/squads/clubs?" + query, { signal: controller.signal }).then(response => {
      if (!response.ok) throw Error("SQUAD_LOGOS_READ_FAILED")
      return response.json() as Promise<{ logos: { slug: string; src: string | null }[] }>
    }).then(data => { if (!controller.signal.aborted) setClubLogos(Object.fromEntries(data.logos.map(row => [row.slug, row.src]))) })
      .catch(() => { if (!controller.signal.aborted) setClubLogos({}) })
    return () => controller.abort()
  }, [context, sourceClubSlugs])
  function navigate(id?: string, nextContext = context) {
    closeManageMenu(false)
    setGeneralSearch(undefined)
    setSearchDraft("")
    setSlotPickerOpen(false)
    setSelectedSlot(undefined)
    setInspectedSlug("")
    setMoving(undefined)
    const next = new URLSearchParams({ context: nextContext })
    if (id) next.set("squad", id)
    router.push(localizedHref(locale, "/elencos?" + next), { scroll: false })
  }
  function execute(command: SquadCommand) {
    if (!active) return false
    const fresh = parseWorkspace(scoutWorkspace.snapshot()).squads.find(squad => squad.id === active.id)
    if (!fresh) return false
    if (command.type === "club" && command.replace && squadNeedsReplacementConfirmation(fresh) &&
      !window.confirm(en ? "Replace this squad, its lineup and transfer plans?" : "Substituir este elenco, sua escalação e os planos de transferências?")) return false
    if(scoutWorkspace.updateSquad(active.id, command)===false)return false
    if (["club", "formation"].includes(command.type)) { setSlotPickerOpen(false); setGeneralSearch(undefined) }
    if (["assign", "arrange", "formation", "club", "plan", "role"].includes(command.type)) setMoving(undefined)
    if (command.type === "plan" && ["SELL", "LOAN_OUT"].includes(command.plan.kind)) setSelectedSlot(undefined)
    if (command.type === "club") { setSelectedSlot(undefined); setInspectedSlug(""); setInspectedPosition("") }
    setMessage(scoutWorkspace.isPersistent() ? (en ? "Squad saved." : "Elenco salvo.") :
      (en ? "Saved for this session. Browser storage is unavailable." : "Salvo nesta sessão. O armazenamento do navegador está indisponível."))
    return true
  }
  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const name = new FormData(form).get("name")
    if (typeof name !== "string" || !name.trim()) return
    const id = crypto.randomUUID()
    scoutWorkspace.createSquad(id, name, context)
    if (!parseWorkspace(scoutWorkspace.snapshot()).squads.some(squad => squad.id === id)) return
    form.reset()
    setCreating(false)
    navigate(id)
  }
  function importFirst(command: SquadCommand) {
    if (command.type !== "club" || creationCommitted.current) return false
    const id = crypto.randomUUID()
    const imported = createSquadFromClub(id, "GAME", command)
    if (!imported) return false
    // Persist only the complete, validated import. Cancellation and network errors
    // never create a placeholder squad or alter an existing one.
    scoutWorkspace.createSquad(id, imported.name, "GAME", imported)
    if (!parseWorkspace(scoutWorkspace.snapshot()).squads.some(squad => squad.id === id)) {
      setMessage(en ? "Squad limit reached." : "Limite de elencos atingido.")
      return false
    }
    creationCommitted.current = true
    navigate(id, "GAME")
    return true
  }
  function closeClubCreation() {
    router.replace(href, { scroll: false })
    requestAnimationFrame(() => newSquadButton.current?.focus())
  }
  function closeInspection() {
    setSelectedSlot(undefined); setInspectedSlug(""); setMoving(undefined)
    requestAnimationFrame(() => searchInput.current?.focus())
  }
  function closePicker() {
    setSlotPickerOpen(false)
    requestAnimationFrame(() => lastSlotButton.current?.focus())
  }
  function closeManageMenu(restoreFocus = true) {
    const menu = manageMenu.current
    if (!menu) return
    menu.open = false
    if (restoreFocus) requestAnimationFrame(() => menu.querySelector("summary")?.focus())
  }
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const query = searchDraft.trim().slice(0, 120)
    setSearchDraft(query)
    setGeneralSearch({ key: selectionKey, query })
  }
  function closeGeneralSearch() {
    setGeneralSearch(undefined)
    requestAnimationFrame(() => searchInput.current?.focus())
  }
  function chooseSlot(slot: string) {
    setGeneralSearch(undefined)
    setMoving(undefined)
    setSlotPickerOpen(true)
    setSelectedSlot({ key: selectionKey, id: slot })
    setInspectedSlug(active?.lineup[slot] ?? "")
    setInspectedPosition("")
  }
  function moveTo(slot?: string, slug = movingSlug) {
    if (!active || !slug || !active.players.includes(slug)) return
    execute({ type: "assign", slug, slot })
    setSlotPickerOpen(false)
    setMoving(undefined)
    setSelectedSlot(slot ? { key: selectionKey, id: slot } : undefined)
    setInspectedSlug(slug)
    setInspectedPosition("")
  }
  function dropPlayer(event: React.DragEvent, slot?: string) {
    event.preventDefault()
    moveTo(slot, event.dataTransfer.getData("application/x-futscout-player") || event.dataTransfer.getData("text/plain"))
  }
  const bySlug = new Map(players.map(player => [player.slug, player]))
  const visiblePlayers = active?.players.flatMap(slug => bySlug.get(slug) ? [bySlug.get(slug)!] : []) ?? []
  const starters = active ? Object.values(active.lineup) : []
  const projectedPlayers = visiblePlayers.filter(player => active && !isSquadDeparture(active, player.slug))
  const startingPlayers = projectedPlayers.filter(player => starters.includes(player.slug))
  const mean = (values: (number | null)[], minimum = 0, maximum = 120) => {
    const valid = values.filter((value): value is number => typeof value === "number" && Number.isFinite(value) && value >= minimum && value <= maximum)
    return valid.length ? (valid.reduce((sum, value) => sum + value, 0) / valid.length).toLocaleString(en ? "en-GB" : "pt-BR", { maximumFractionDigits: 1 }) : "—"
  }
  const targetPosition = active && currentSlot ? squadSlots(active.formation).flat().find(slot => slot.id === currentSlot)?.position : undefined
  const slotPlayer = active && currentSlot ? bySlug.get(active.lineup[currentSlot]) : undefined
  const inspected = slotPlayer ?? (active?.players.includes(inspectedSlug) ? bySlug.get(inspectedSlug) : undefined)
  const eligiblePositions = inspected ? [...new Set([inspected.position, inspected.secondaryPosition, ...(inspected.secondaryPositions ?? [])].filter(Boolean))] as string[] : []
  const position = targetPosition ?? (eligiblePositions.includes(inspectedPosition) ? inspectedPosition : inspected?.position)
  const roleOptions = position ? squadRoleOptions(position) : []
  const plannedRole = inspected && active?.roles?.[inspected.slug]
  const selectedRoleCode = inspected && position ? plannedRole && FC_IQ_CODES[plannedRole.code]?.position === position ? plannedRole.code : preferredSquadRole(inspected,position) : undefined
  const selectedRole = selectedRoleCode === undefined ? undefined : FC_IQ_CODES[selectedRoleCode]
  const reserves = active?.players.filter(slug => !starters.includes(slug) && !isSquadDeparture(active,slug)) ?? []
  const nativeCurrent = !members.loading && !members.error && active?.lineupSource?.kind === "NATIVE" && Object.values(active.lineup).length === 11 && Object.values(active.lineup).every(slug => bySlug.get(slug)?.nativeLineupCurrent === true)
  const departures = active?.players.filter(slug => isSquadDeparture(active,slug)) ?? []
  const editPlayer = () => { sidebar.current?.scrollIntoView({behavior:'smooth',block:'start'}); sidebar.current?.focus({preventScroll:true}) }
  function inspectReserve(slug: string) { setSelectedSlot(undefined); setInspectedSlug(slug); setInspectedPosition(''); setMoving(undefined) }
  const reading = members.loading
  const inspectedPending = !!inspectedSlug && !inspected && reading
  return <>
    <header className={`playersPageHeader${!active ? " squadLandingIntro" : " squadEditorHeading"}`}>
      <h1 ref={pageHeading} tabIndex={-1}>{active || !favorites.ready && params.has("squad") ? (en ? "Squads" : "Elencos") : (en ? "Build your squad" : "Monte seu elenco")}</h1>
      {!active && !(params.has("squad") && !favorites.ready) && <p>{en ? "Start with an EA FC club, organize your starters and reserves, and find signings for your Career Mode." : "Comece com um clube do EA FC, organize titulares e reservas e encontre reforços para o seu Modo Carreira."}</p>}
    </header>
    {!favorites.ready ? <p role="status">{en ? "Loading squads…" : "Carregando elencos…"}</p> : <>
      {active && <Link className="squadBackLink" href={entryHref} prefetch={false}>{en ? "My squads" : "Meus elencos"}</Link>}
      <div className={active ? "squadToolbar squadHeader" : "squadEntryActions"}>
        {active && <span className="squadContext">EA FC 27</span>}
        {active && <label>{en ? "Current squad" : "Elenco atual"}<select value={active.id} onChange={event => navigate(event.target.value)}>
          {squads.map(squad => <option value={squad.id} key={squad.id}>{squad.name}</option>)}
        </select></label>}
        <button ref={newSquadButton} type="button" className={`uiButton ${active ? "uiButtonSecondary" : "uiButtonPrimary"}`} disabled={workspace.squads.length >= SQUAD_LIMIT} aria-expanded={importingFirst} aria-controls="squad-create-club" onClick={() => {
          creationCommitted.current = false; setCreating(false); router.push(href + "&create=club", { scroll: false })
        }}>{active ? (en ? "Create squad" : "Criar elenco") : (en ? "Create squad with a club" : "Criar elenco com um clube")}</button>
        {active && <details ref={manageMenu} className="scoutDisclosure squadManage" onKeyDown={event => {
          if (event.key === "Escape") { event.preventDefault(); closeManageMenu() }
        }}><summary className="uiButton uiButtonSecondary">{en ? "Manage" : "Gerenciar"}<span aria-hidden="true">⌄</span></summary>
          <div className="squadManageMenu">
            <a href="#squad-editor" onClick={() => { closeManageMenu(false); requestAnimationFrame(() => editorControls.current?.focus({ preventScroll: true })) }}>{en ? "Edit squad" : "Editar elenco"}</a>
            <details className="squadRename"><summary>{en ? "Rename" : "Renomear"}</summary>
              <form className="scoutInlineForm" key={active.id + active.name} onSubmit={event => {
                event.preventDefault()
                const name = new FormData(event.currentTarget).get("name")
                if (typeof name === "string" && execute({ type: "rename", name })) closeManageMenu()
              }}>
                <label htmlFor="rename-squad">{en ? "Squad name" : "Nome do elenco"}</label>
                <input id="rename-squad" name="name" defaultValue={active.name} maxLength={64} required />
                <button className="uiButton uiButtonSecondary">{en ? "Rename" : "Renomear"}</button>
              </form>
            </details>
              <button type="button" data-ui-variant="secondary" disabled={workspace.squads.length >= SQUAD_LIMIT} onClick={() => {
              const id = crypto.randomUUID()
              if(scoutWorkspace.createSquad(id, active.name + (en ? " copy" : " cópia"), context, active)===false)return
              navigate(id)
            }}>{en ? "Duplicate squad" : "Duplicar elenco"}</button>
            {workspace.squads.length < SQUAD_LIMIT && <button type="button" onClick={() => { setCreating(true); if (importingFirst) router.replace(href, { scroll: false }); closeManageMenu(false) }}>{en ? "Create empty squad" : "Criar elenco vazio"}</button>}
            <button data-ui-variant="danger" className="squadDelete" type="button" onClick={() => {
              if (window.confirm(en ? `Delete ${active.name}?` : `Excluir ${active.name}?`)) { if(scoutWorkspace.removeSquad(active.id)===false)return; navigate() }
            }}>{en ? "Delete squad" : "Excluir elenco"}</button>
          </div>
        </details>}
      </div>
      {importingFirst && <section id="squad-create-club" className="squadCreateClub" aria-label={en ? "Create squad from a club" : "Criar elenco de um clube"} onKeyDown={event => {
        if (event.key === "Escape") { event.preventDefault(); closeClubCreation() }
      }}>
        <div className="squadToolbar"><h2>{en ? "Create squad from a club" : "Criar elenco de um clube"}</h2><button type="button" className="uiButton uiButtonSecondary" onClick={closeClubCreation}>{en ? "Cancel" : "Cancelar"}</button></div>
        <SquadClubImport locale={locale} context="GAME" execute={importFirst} mode="create" initiallyOpen />
      </section>}
      {creating && active && <form id="squad-create" className="scoutInlineForm squadCreateForm" onSubmit={create}>
          <label htmlFor="squad-name">{en ? "New squad name" : "Nome do novo elenco"}</label>
          <input ref={createInput} id="squad-name" name="name" placeholder={en ? "Squad name" : "Nome do elenco"} required maxLength={64} />
          <button className="uiButton uiButtonPrimary">{en ? "Create squad" : "Criar elenco"}</button>
          <button type="button" className="uiButton uiButtonSecondary" onClick={() => { setCreating(false); closeManageMenu() }}>{en ? "Cancel" : "Cancelar"}</button>
        </form>}
      {!active && params.has("squad") && <p role="status">{en ? "This squad is not available in this browser." : "Este elenco não está disponível neste navegador."}</p>}
      {!active && squads.length > 0 && <section className="squadSavedSection" aria-labelledby="squad-saved-title">
        <h2 id="squad-saved-title">{en ? "My squads" : "Meus elencos"}</h2>
        <ul className="squadSavedList">{squads.map(squad => <li key={squad.id}>
          <span className="squadSavedIdentity">{squad.sourceClub && <ClubBadge locale={locale} name={squad.sourceClub.name} src={clubLogos[squad.sourceClub.slug]} size="list" />}<span>{squad.name}</span></span><Link className="uiButton uiButtonSecondary" prefetch={false} href={localizedHref(locale,"/elencos?"+new URLSearchParams({context,squad:squad.id}))}
            aria-label={`${en ? "Open" : "Abrir"} ${squad.name}`}>{en ? "Open" : "Abrir"}</Link>
        </li>)}</ul>
      </section>}
      {active && <>
        <div className="squadOverview">
          <dl className="squadMetrics squadPrimaryMetrics" aria-busy={reading}>
            <div><dt>{en ? "Starting XI" : "Titulares"}</dt><dd>{starters.length}/11</dd></div>
            <div><dt>{en ? "Starting OVR" : "OVR titular"}</dt><dd>{reading ? "…" : mean(startingPlayers.map(player => player.baseOverall), 1, 99)}</dd></div>
            <div><dt>{en ? "Average age · full squad" : "Idade média · elenco completo"}</dt><dd>{reading ? "…" : mean(projectedPlayers.map(player => player.age))}</dd></div>
          </dl>
          <details className="scoutDisclosure squadSportsDetails"><summary>{en ? "View details" : "Ver detalhes"}</summary>
            <dl className="squadMetrics" aria-busy={reading}>
              <div><dt>{en ? "Projected squad" : "Elenco projetado"}</dt><dd>{active.players.filter(slug => !isSquadDeparture(active, slug)).length}/{SQUAD_PLAYER_LIMIT}</dd></div>
              <div><dt>{en ? "Squad OVR" : "OVR do elenco"}</dt><dd>{reading ? "…" : mean(projectedPlayers.map(player => player.baseOverall), 1, 99)}</dd></div>
              <div><dt>{en ? "Potential · full squad" : "Potencial · elenco completo"}</dt><dd>{reading ? "…" : mean(projectedPlayers.map(player => player.potential), 1, 99)}</dd></div>
            </dl>
          </details>
        </div>
        {movingSlug && <div className="squadMoveStatus" role="status">{en ? "Choose a position for" : "Escolha uma posição para"} {bySlug.get(movingSlug)?.name ?? movingSlug}
          <button type="button" className="uiButton uiButtonSecondary" onClick={() => setMoving(undefined)}>{en ? "Cancel" : "Cancelar"}</button>
        </div>}
        {slotPickerOpen && currentSlot && targetPosition && <SquadPositionPicker key={selectionKey + currentSlot} locale={locale} context={context} position={targetPosition}
          players={projectedPlayers.filter(player => fitsSquadPosition(player,targetPosition))} currentSlug={active.lineup[currentSlot]} loading={reading}
          blocked={departures} full={active.players.length >= SQUAD_PLAYER_LIMIT} roster={active.players}
          close={closePicker} select={slug => {
            if (execute({type:active.players.includes(slug)?"assign":"add",slug,slot:currentSlot})) {
              setInspectedSlug(slug);closePicker()
            }
          }} />}
        {generalSearch?.key === selectionKey && <SquadPositionPicker key={selectionKey + ":general"} locale={locale} context={context}
          initialQuery={generalSearch.query} onQueryChange={setSearchDraft} players={[]} blocked={[...active.players, ...departures]}
          full={active.players.length >= SQUAD_PLAYER_LIMIT} roster={active.players} close={closeGeneralSearch}
          select={slug => { if (execute({ type: "add", slug })) closeGeneralSearch() }} />}
        <section className="squadSearchBar" aria-label={en ? "Find players" : "Buscar jogadores"}>
          <form className="squadPlayerSearch" onSubmit={search}>
            <label htmlFor="squad-search">{en ? "Add a player" : "Adicionar jogador"}</label>
            <div className="squadSearchControls"><input ref={searchInput} id="squad-search" name="q" type="search" value={searchDraft} onChange={event => setSearchDraft(event.target.value)} minLength={2} maxLength={120} placeholder={en ? "Name, club or nationality" : "Nome, clube ou nacionalidade"} />
              <button className="uiButton uiButtonPrimary">{en ? "Search" : "Buscar"}</button></div>
          </form>
          <details className="scoutDisclosure squadSearchAlternatives"><summary>{en ? "Other ways to add" : "Outras formas de adicionar"}</summary>
            <div className="scoutInlineForm">
              <Link className="uiButton uiButtonSecondary" href={localizedHref(locale, "/jogadores?membershipContext=" + context)} prefetch={false}>{en ? "Explore players" : "Explorar jogadores"}</Link>
              <button className="uiButton uiButtonSecondary" type="button" disabled={!favorites.slugs.length || active.players.length >= SQUAD_PLAYER_LIMIT}
                onClick={() => execute({ type: "import", players: favorites.slugs })}>{en ? "Add favorites" : "Adicionar favoritos"}</button>
            </div>
          </details>
        </section>
        <div className="squadBuilderGrid">
          {(inspected || inspectedSlug || currentSlot) && <section ref={sidebar} tabIndex={-1} className="squadPicker" aria-label={en ? "Player panel" : "Painel do jogador"}>
            <div className="squadSelectedHeader">
              {inspected ? <div className="squadSelectedIdentity"><PlayerImage locale={locale} src={inspected.image} alt={inspected.name} width={52} height={52} className="squadPortrait" fallbackClassName="squadPortrait" /><div><h3>{inspected.name}</h3>{eligiblePositions.map(value=><span key={value} className="positionText" data-position-family={profilePositionFamily(value)}>{displayPosition(value,locale)} </span>)} · OVR {inspected.baseOverall}<small>{inspected.club ?? (en?'Club unavailable':'Clube indisponível')}</small></div></div>
                : <h3>{targetPosition ? <span className="positionText" data-position-family={profilePositionFamily(targetPosition)}>{displayPosition(targetPosition, locale)}</span> : en ? "Add players" : "Adicionar jogadores"}</h3>}
              <div className="squadSelectedControls">
                {inspected && position && (currentSlot ? <button type="button" className="uiButton uiButtonPrimary" onClick={()=>chooseSlot(currentSlot)}>{en?'Replace player':'Trocar jogador'}</button>
                  : <button type="button" className="uiButton uiButtonPrimary" disabled={isSquadDeparture(active,inspected.slug)} onClick={()=>{setMoving({key:selectionKey,slug:inspected.slug});document.querySelector('.squadPitch')?.scrollIntoView({behavior:'smooth',block:'center'})}}>{en?'Choose starting position':'Escolher posição titular'}</button>)}
                <button type="button" className="uiButton uiButtonSecondary squadBackToSearch" onClick={closeInspection}>{en ? "Close details" : "Fechar detalhes"}</button>
              </div>
            </div>
            {inspectedPending && <p role="status">{en ? "Loading player details…" : "Carregando detalhes do jogador…"}</p>}
            {inspected && position && <>
              {currentSlot && <details className="scoutDisclosure squadPlayerOptions"><summary>{en?'Position and reserves':'Posição e reservas'}</summary>
                <div className="scoutInlineForm">
                  {currentSlot && <button type="button" className="uiButton uiButtonSecondary" disabled={isSquadDeparture(active,inspected.slug)} onClick={()=>{setMoving({key:selectionKey,slug:inspected.slug});document.querySelector('.squadPitch')?.scrollIntoView({behavior:'smooth',block:'center'})}}>{en?'Move to another position':'Mover de posição'}</button>}
                  {currentSlot && <button type="button" className="uiButton uiButtonSecondary" onClick={()=>moveTo(undefined,inspected.slug)}>{en?'Move to reserves':'Mover à reserva'}</button>}
                </div>
              </details>}
              <details className="scoutDisclosure squadPlayerTactics"><summary>{en?'Role and focus':'Função e foco'}</summary>
              <SquadRoleBadge player={inspected} position={position} code={selectedRoleCode} locale={locale} />
              <div className="scoutInlineForm squadRoleControls">
                {!targetPosition && <label>{en?'Position':'Posição'}<select value={position} onChange={event=>setInspectedPosition(event.target.value)}>{eligiblePositions.map(value=><option key={value} value={value}>{displayPosition(value,locale)}</option>)}</select></label>}
                <label>FC IQ<select value={selectedRoleCode ?? ''} onChange={event=>execute({type:'role',slug:inspected.slug,code:event.target.value?Number(event.target.value):null})}>
                  <option value="">—</option>{roleOptions.map(role=><option key={role.code} value={role.code}>{en?englishFcIqRole(role.name,position):role.name}{nativeSquadRole(inspected,role.name,position)?.familiarity??''}</option>)}
                </select></label>
                {selectedRole && selectedRoleCode!==undefined && <label>{en?'Focus':'Foco'}<select value={plannedRole?.code===selectedRoleCode?plannedRole.focus??'':''} onChange={event=>execute({type:'role',slug:inspected.slug,code:selectedRoleCode,focus:event.target.value||undefined})}><option value="">—</option>{selectedRole.availableFocuses?.map(focus=><option key={focus} value={focus}>{en?englishFcIqFocus(focus):focus}</option>)}</select></label>}
              </div>
              </details>
              <details className="scoutDisclosure squadSecondaryActions"><summary>{en?'More player actions':'Mais ações do jogador'}</summary>
              <div className="squadInspectedEconomics"><span>{en?'Game market value: ':'Valor de mercado GAME: '}{inspected.market?formatCompactCurrency(inspected.market.amount,locale,inspected.market.currency):'—'}</span><span>{en?'Game weekly wage: ':'Salário semanal GAME: '}{inspected.weeklyWage?formatCompactCurrency(inspected.weeklyWage.amount,locale,inspected.weeklyWage.currency):'—'}</span></div>
              <PlayerActions locale={locale} slug={inspected.slug} name={inspected.name} showLists={false} />
              <div className="scoutInlineForm"><Link className="uiButton uiButtonSecondary" href={compareHref(locale,[inspected.slug],{context})} prefetch={false}>{en?'Compare replacements':'Comparar substitutos'}</Link>
                <button type="button" className="uiButton uiButtonDanger" onClick={()=>{if(window.confirm(en?`Remove ${inspected.name} from this squad?`:`Remover ${inspected.name} deste elenco?`)){execute({type:'remove',slug:inspected.slug});closeInspection()}}}>{en?'Remove':'Remover'}</button>
              </div>
              </details>
              <SquadPlayerPlan key={active.id+inspected.slug+JSON.stringify(active.plans?.[inspected.slug]??{})} slug={inspected.slug} plan={active.plans?.[inspected.slug]} locale={locale} currency={active.budget?.currency} execute={execute} />
            </>}
          </section>}
          <div className="squadTeamColumn">
          <h2>{en ? "Starting XI" : "Titulares"}</h2>
          <div ref={editorControls} id="squad-editor" tabIndex={-1} className="squadToolbar squadTacticsToolbar">
          <label className="squadFormation">{en ? "Formation" : "Formação"}<select value={active.formation} onChange={event => execute({ type: "formation", formation: event.target.value as SquadFormation })}>
            {Object.keys(SQUAD_FORMATIONS).map(formation => <option value={formation} key={formation}>{formation.replace(/-wide$/, en ? " · wide" : " · aberto").replace(/-narrow$/, en ? " · narrow" : " · fechado").replace(/-flat$/, en ? " · flat" : " · em linha").replace(/-attack$/, en ? " · attack" : " · ataque").replace(/-defend$/, en ? " · defend" : " · defesa").replace(/-holding$/, en ? " · holding" : " · contenção")}</option>)}
          </select></label>
          <div className="squadTacticsActions"><button className="uiButton uiButtonSecondary" type="button" disabled={!inSync || !visiblePlayers.length}
            onClick={() => execute({ type: "arrange", players: visiblePlayers })}>{en ? "Arrange by position" : "Organizar por posição"}</button>
          <label className="squadRolesToggle"><input type="checkbox" checked={showRoles} onChange={event => setShowRoles(event.target.checked)} />{en ? "Show roles" : "Mostrar funções"}</label></div>
          </div>
          {active.lineupSource?.kind === "SUGGESTED" && <small className="squadLineupSource">{en ? "Automatic organization by FutScout" : "Organização automática do FutScout"}</small>}
          {nativeCurrent && <small className="squadLineupSource">{en ? "EA FC starters" : "Titulares EA FC"}</small>}
          <TacticalPitch className="squadPitch" label={en ? "Starting lineup" : "Escalação titular"} rows={squadSlots(active.formation)} renderSlot={slot => {
                const slug = active.lineup[slot.id]
                const player = bySlug.get(slug)
                return <article key={slot.id} className="squadPitchSlot" data-player-slug={slug} data-selected={slot.id === currentSlot || slug === movingSlug}
                  draggable={!!player} onDragStart={event => { if (slug) { event.dataTransfer.setData("application/x-futscout-player", slug); event.dataTransfer.setData("text/plain", slug); event.dataTransfer.effectAllowed = "move" } }}
                  onDragOver={event => event.preventDefault()} onDrop={event => dropPlayer(event, slot.id)}>
                  <button type="button" className="squadSlotButton" aria-pressed={slot.id === currentSlot}
                    aria-label={displayPosition(slot.position, locale) + " · " + (player?.name ?? (slug ? (reading ? (en ? "Loading player" : "Carregando jogador") : en ? "Unavailable" : "Indisponível") : en ? "Choose player" : "Escolher jogador"))}
                    onClick={event => {
                      lastSlotButton.current = event.currentTarget
                      if (movingSlug && movingSlug !== slug) moveTo(slot.id)
                      else chooseSlot(slot.id)
                    }}>
                    <span className="positionText" data-position-family={profilePositionFamily(slot.position)}>{displayPosition(slot.position, locale)}</span>
                    {player ? <><PlayerImage locale={locale} src={player.image} alt={player.name} width={52} height={52} className="squadPortrait" fallbackClassName="squadPortrait" /><SquadRating label="OVR" value={player.baseOverall} compact /></> : <span className="squadEmptySlot" data-loading={!!slug && reading}>{slug ? (reading ? "…" : "—") : "+"}</span>}
                  </button>
                  {player ? <Link href={playerProfileHref(locale, player.slug, undefined, context === "REAL" ? "real" : "ea")} prefetch={false}>{player.name}</Link>
                    : slug ? <span className="squadSlotState">{reading ? (en ? "Loading…" : "Carregando…") : en ? "Unavailable" : "Indisponível"}</span> : null}
                  {player && !fitsSquadPosition(player, slot.position) && <span className="squadMismatch">{en ? "Out of position" : "Fora de posição"}</span>}
                  {player && showRoles && <SquadRoleBadge player={player} position={slot.position} code={active.roles?.[slug]?.code} locale={locale} />}
                  {player && slot.id === currentSlot && <button className="squadEditPlayer" type="button" onClick={editPlayer}>{en?'Edit':'Editar'}</button>}
                </article>
              }}/>
          <section className="squadReserves" aria-label={en?'Reserves':'Reservas'}><h3>{en?'Reserves':'Reservas'} <small>{reserves.length}</small></h3>
            <button type="button" className="uiButton uiButtonSecondary squadBenchTarget" aria-disabled={!movingSlug} onClick={()=>moveTo()} onDragOver={event=>event.preventDefault()} onDrop={event=>dropPlayer(event)}>{en?'Move to reserves':'Mover para reservas'}</button>
            <div className="squadReserveGrid">{reserves.map(slug=><SquadRosterCard key={slug} player={bySlug.get(slug)} slug={slug} locale={locale} context={context} loading={reading} code={active.roles?.[slug]?.code} selected={inspectedSlug===slug} inspect={()=>inspectReserve(slug)} edit={editPlayer} />)}</div>
          </section>
          {departures.length>0&&<details className="scoutDisclosure squadDepartures"><summary>{en?'Planned departures':'Saídas planejadas'} ({departures.length})</summary><div className="squadReserveGrid">{departures.map(slug=><SquadRosterCard key={slug} player={bySlug.get(slug)} slug={slug} locale={locale} context={context} code={active.roles?.[slug]?.code} selected={inspectedSlug===slug} departure inspect={()=>inspectReserve(slug)} edit={editPlayer} />)}</div></details>}
          </div>
        </div>
        <SquadAllPlayers squad={active} players={players} locale={locale} loading={reading} />
        <SquadFinance key={active.id} squad={active} members={visiblePlayers} locale={locale} loading={reading} execute={execute} />
        {!inSync && <p role="status">{members.error?(en?'Could not update players.':'Não foi possível atualizar os jogadores.'):(en?'Updating players…':'Atualizando jogadores…')}{members.error&&<button type="button" className="uiButton uiButtonSecondary" onClick={members.retry}>{en?'Try again':'Tentar novamente'}</button>}</p>}
        {!scoutWorkspace.isPersistent() && <p role="status">{en ? "Saved for this session. Browser storage is unavailable." : "Salvo nesta sessão. O armazenamento do navegador está indisponível."}</p>}
      </>}
      <p className="srOnly" role="status">{message}</p>
    </>}
  </>
}
