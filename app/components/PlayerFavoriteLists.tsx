"use client"

import { useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import { useDismissiblePlayerMenu } from "./useDismissiblePlayerMenu"
import { FAVORITES_LIMIT } from "../../lib/playerSelections"
import { WORKSPACE_LIMIT } from "../../lib/scoutWorkspace"
import { gameFavoritesHref } from "../../lib/favoritesNavigation"
import { t, type Locale } from "../../lib/i18n"
import { scoutWorkspace, useFavoriteLists } from "./useScoutWorkspace"
import { useHydrationReady } from "./useHydrationReady"

export default function PlayerFavoriteLists({ locale, slug, name }: { locale: Locale; slug: string; name: string }) {
  const lists = useFavoriteLists()
  const ready = useHydrationReady()
  const disclosure = useRef<HTMLDetailsElement>(null)

  const [creating, setCreating] = useState(false)
  const [feedback, setFeedback] = useState("")
  const [createdId, setCreatedId] = useState<string | null>(null)
  const en = locale === "en"
  useDismissiblePlayerMenu(disclosure)

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const title = new FormData(event.currentTarget).get("name")
    if (typeof title !== "string" || !title.trim()) return
    const id = crypto.randomUUID()
    const result = scoutWorkspace.createListWithPlayer(id, title, slug)
    if(result.status==='auth_required')return
    if (result.status === "created") {
      setCreatedId(id)
      setCreating(false)
      setFeedback(en ? `List created with ${name}.` : `Lista criada com ${name}.`)
    } else {
      setFeedback(result.status === "full" ? t(locale, "favoritesListLimit", { count: WORKSPACE_LIMIT })
        : result.status === "error" ? t(locale, "favoriteListWriteFailed")
        : en ? "Could not create the list." : "Não foi possível criar a lista.")
    }
  }

  return <details ref={disclosure} className="scoutDisclosure playerFavoriteLists">
    <summary aria-label={(en ? "Add " : "Adicionar ") + name + (en ? " to a list" : " a uma lista")}>
      {en ? "+ Add" : "+ Adicionar"}
    </summary>
    <div className="playerFavoriteListPanel">
      {lists.length ? <ul className="scoutItems">{lists.map(list => {
        const saved = list.players.includes(slug)
        const label = saved ? (en ? `Remove from ${list.name}` : `Remover de ${list.name}`)
          : (en ? `Add to ${list.name}` : `Adicionar a ${list.name}`)
        return <li key={list.id}><button type="button" data-ui-variant={saved ? "danger" : "primary"} aria-pressed={saved} aria-label={label}
          disabled={!ready || !saved && list.players.length >= FAVORITES_LIMIT}
          title={!saved && list.players.length >= FAVORITES_LIMIT ? t(locale, "favoriteListFull", { name: list.name, count: FAVORITES_LIMIT }) : undefined}
          onClick={() => {
            const result = scoutWorkspace.setListPlayer(list.id, slug, !saved)
            if(result.status==='auth_required')return
            setCreatedId(null)
            setFeedback(result.status === "added" || result.status === "removed"
              ? t(locale, result.status === "added" ? "favoriteListAdded" : "favoriteListRemoved", { name: list.name })
              : result.status === "full" ? t(locale, "favoriteListFull", { name: list.name, count: FAVORITES_LIMIT })
              : result.status === "error" ? t(locale, "favoriteListWriteFailed")
              : result.status === "missing" ? t(locale, "favoriteListUnavailable") : "")
          }}><span>{list.name}</span><span aria-hidden="true">{saved ? (en ? "✓ Added" : "✓ Adicionado") : (en ? "+ Add" : "+ Adicionar")}</span></button></li>
      })}</ul> : <p className="mutedText">{en ? "No lists yet." : "Você ainda não tem listas."}</p>}
      {creating ? <form onSubmit={create} className="playerFavoriteListCreate">
        <label>{t(locale, "favoritesNewName")}<input name="name" required maxLength={64} autoFocus /></label>
        <div><button type="submit" data-ui-variant="primary">{en ? "Create and add" : "Criar e adicionar"}</button>
          <button type="button" data-ui-variant="secondary" onClick={() => setCreating(false)}>{t(locale, "favoritesCancel")}</button></div>
      </form> : <button type="button" data-ui-variant="primary" className="playerFavoriteListNew" disabled={!ready || lists.length >= WORKSPACE_LIMIT}
        onClick={() => { setFeedback(""); setCreatedId(null); setCreating(true) }}>
        {en ? "+ New list with this player" : "+ Nova lista com este jogador"}
      </button>}
      {feedback && <p role="status" className="playerFavoriteListFeedback">{feedback}</p>}
      {createdId && <Link href={gameFavoritesHref(locale, [slug], createdId)}>{en ? "Open list" : "Abrir lista"}</Link>}
    </div>
  </details>
}
