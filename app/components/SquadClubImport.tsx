"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import ClubBadge from "./ClubBadge"
import type { AssetReference } from "../../lib/assetPipeline"
import type { Locale } from "../../lib/i18n"
import type { ScoutContext } from "../../lib/scoutWorkspace"
import { SQUAD_PLAYER_LIMIT, type SquadCommand } from "../../lib/squadBuilder"
import { isPlayerSlug } from "../../lib/playerSelections"

type Club = { slug: string; name: string; count: number; asset?: AssetReference | null }
export default function SquadClubImport({ locale, context, execute, initiallyOpen=false, mode="import" }: {
  locale: Locale; context: ScoutContext; execute: (command: SquadCommand) => boolean; initiallyOpen?:boolean; mode?: "import" | "create"
}) {
  const en = locale === "en"
  const [clubs, setClubs] = useState<Club[]>([])
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [total, setTotal] = useState<number>()
  const [query, setQuery] = useState("")
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const [pending, setPending] = useState<Extract<SquadCommand, {type:"club"}>>()
  const importing = useRef(false), committed = useRef(false)
  const searchInput = useRef<HTMLInputElement>(null)
  const abort = useRef<AbortController | undefined>(undefined)
  useEffect(() => () => abort.current?.abort(), [])
  useEffect(() => { if (mode === "create") searchInput.current?.focus() }, [mode])
  async function load(nextPage = 1, search = query) {
    abort.current?.abort()
    const controller = new AbortController(); abort.current = controller
    setBusy(true); setMessage("")
    setPending(undefined)
    try {
      const params = new URLSearchParams({ context, page: String(nextPage), q: search })
      const response = await fetch("/api/squads/clubs?" + params, { signal: controller.signal })
      if (!response.ok) throw Error("CLUBS_READ_FAILED")
      const data = await response.json()
      if (!controller.signal.aborted) { setClubs(data.clubs); setPage(data.page); setPages(data.totalPages); setTotal(data.total); setQuery(search)
        if (!data.clubs.length) setMessage(en ? "No clubs found." : "Nenhum clube encontrado.") }
    } catch { if (!controller.signal.aborted) setMessage(en ? "Could not load clubs. Try again." : "Não foi possível carregar os clubes. Tente novamente.") }
    finally { if (!controller.signal.aborted) setBusy(false) }
  }
  async function importClub(club: Club) {
    if (importing.current || committed.current) return
    importing.current = true
    abort.current?.abort()
    const controller = new AbortController(); abort.current = controller
    setBusy(true); setMessage("")
    try {
      const response = await fetch("/api/squads/clubs?" + new URLSearchParams({ context, locale, club: club.slug }), { signal: controller.signal })
      if (!response.ok) throw Error("CLUB_IMPORT_FAILED")
      const data = await response.json()
      if (controller.signal.aborted) return
      if (!Number.isSafeInteger(data.total) || data.total < 1 || !Array.isArray(data.players) || data.total !== data.players.length ||
        new Set(data.players).size !== data.total || data.total > SQUAD_PLAYER_LIMIT || data.players.some((slug: unknown) => !isPlayerSlug(slug)) ||
        data.club?.slug !== club.slug || typeof data.club?.name !== "string" || !data.club.name.trim()) {
        setMessage(en ? "Could not verify the complete roster. Your squads are unchanged." : "Não foi possível conferir o elenco completo. Seus elencos não foram alterados.")
        return
      }
      const command: Extract<SquadCommand, {type:"club"}> = { type: "club", club: data.club, players: data.players, replace: true, setup: data.setup, candidates: data.candidates }
      if (mode === "create") { setPending(command); return }
      if (!execute(command)) return
      document.querySelector(".squadPitch")?.scrollIntoView({ behavior: "smooth", block: "start" })
      setMessage((en ? "Imported players: " : "Jogadores importados: ") + data.total)
    } catch { if (!controller.signal.aborted) setMessage(en ? "Could not import the complete roster. Try again." : "Não foi possível importar o elenco completo. Tente novamente.") }
    finally { importing.current = false; if (!controller.signal.aborted) setBusy(false) }
  }
  function confirmCreation() {
    if (!pending || committed.current || importing.current) return
    committed.current = true
    if (!execute(pending)) {
      committed.current = false
      setMessage(en ? "Could not create the squad. Your saved squads are unchanged." : "Não foi possível criar o elenco. Seus elencos salvos não foram alterados.")
    }
  }
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = new FormData(event.currentTarget).get("q")
    void load(1, typeof value === "string" ? value.trim().slice(0, 120) : "")
  }
  return <details open={initiallyOpen || undefined} className="scoutDisclosure squadClubImport" onToggle={event => {
    if (event.currentTarget.open && !clubs.length && !busy) void load()
    if (!event.currentTarget.open) { abort.current?.abort(); setBusy(false) }
  }}>
    <summary>{mode === "create" ? (en ? "Choose an EA FC club" : "Escolher um clube do EA FC") : (en ? "Import club roster" : "Importar elenco de clube")}</summary>
    <form className="scoutInlineForm" onSubmit={search}>
      <label className="srOnly" htmlFor={"squad-club-" + mode + "-search"}>{en ? "Club" : "Clube"}</label>
      <input ref={searchInput} name="q" id={"squad-club-" + mode + "-search"} type="search" placeholder={en ? "Club name" : "Nome do clube"} maxLength={120} />
      <button className="uiButton uiButtonSecondary" disabled={busy}>{en ? "Search clubs" : "Buscar clubes"}</button>
    </form>
    {total !== undefined && <p className="mutedText">{en ? "Clubs found: " : "Clubes encontrados: "}{total}</p>}
    <ul className="squadSearchResults" aria-busy={busy}>{clubs.map(club => <li key={club.slug}>
      <div className="squadImportClubIdentity">
        <ClubBadge locale={locale} name={club.name} asset={club.asset} size="list" />
        <span>{club.name} <small>{club.count} {en ? "players" : "jogadores"}</small></span>
      </div>
      <button type="button" className="uiButton uiButtonSecondary" disabled={busy || club.count === 0} onClick={() => void importClub(club)}>{mode === "create" ? (en ? "Select" : "Selecionar") : (en ? "Import" : "Importar")}</button>
    </li>)}</ul>
    {pages > 1 && <div className="scoutInlineForm">
      <button type="button" className="uiButton uiButtonSecondary" disabled={busy || page <= 1} onClick={() => void load(page - 1)}>{en ? "Previous" : "Anterior"}</button>
      <span>{page}/{pages}</span>
      <button type="button" className="uiButton uiButtonSecondary" disabled={busy || page >= pages} onClick={() => void load(page + 1)}>{en ? "Next" : "Próxima"}</button>
    </div>}
    {pending && <section className="squadClubConfirmation" aria-label={en ? "Confirm club squad" : "Confirmar elenco do clube"}>
      <h3>{pending.club.name}</h3><p>{pending.players.length} {en ? "players" : "jogadores"}</p>
      <p>{pending.setup?.source.kind === "NATIVE" ? (en ? "EA FC lineup and formation" : "Escalação e formação do EA FC") : (en ? "Automatic organization by FutScout" : "Organização automática do FutScout")}</p>
      <button type="button" className="uiButton uiButtonPrimary" disabled={busy} onClick={confirmCreation}>{en ? "Create squad" : "Criar elenco"} · {pending.club.name}</button>
    </section>}
    <p role="status">{busy ? en ? "Loading…" : "Carregando…" : message}</p>
  </details>
}
