"use client"
import {ACCOUNT_COMPLETED_EVENT,accountsBrowserEnabled} from '../../lib/accounts/browserBridge'

import Link from "next/link"
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { t, type Locale } from "../../lib/i18n"
import { usePlayerSelections } from "./usePlayerSelections"
import { FAVORITES_LIMIT } from "../../lib/playerSelections"
import { gameFavoritesCatalog, gameFavoritesHref as favoritesUrl, gameFavoritesExploreHref } from "../../lib/favoritesNavigation"
import { scoutWorkspace, useFavoriteLists } from "./useScoutWorkspace"
import { WORKSPACE_LIMIT, type ScoutContext } from "../../lib/scoutWorkspace"
import styles from "./FavoritesView.module.css"

export default function FavoritesView({ locale = "pt", requested, availableSlugs, listId, catalog: incomingCatalog, children }: {
  locale?: Locale; requested: string[]; availableSlugs: string[]; context?: ScoutContext; listId?: string | null; catalog?: string; children?: ReactNode
}) {
  const catalog = gameFavoritesCatalog(incomingCatalog)
  const all = usePlayerSelections("favorites")
  const lists = useFavoriteLists()
  const active = lists.find(list => list.id === listId)
  const missingList = listId !== undefined && !active
  const slugs = active?.players ?? (missingList ? [] : all.slugs)
  const router = useRouter()
  const target = favoritesUrl(locale,slugs,active?.id,catalog)
  const inSync = (!listId || !!active) && slugs.join(",") === requested.join(",")
  const [panel, setPanel] = useState<"create" | "rename" | "delete" | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const newButton = useRef<HTMLButtonElement>(null)
  const optionsButton = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const cancelDelete = useRef<HTMLButtonElement>(null)
  const selector = useRef<HTMLSelectElement>(null)
  const returnFocus = useRef<HTMLButtonElement | null>(null)
  useEffect(()=>{
    if(!accountsBrowserEnabled())return
    const completed=(event:Event)=>{if((event as CustomEvent).detail?.operation==='workspace.saveList'){setPanel(null);setMenuOpen(false);newButton.current?.focus()}}
    window.addEventListener(ACCOUNT_COMPLETED_EVENT,completed)
    return()=>window.removeEventListener(ACCOUNT_COMPLETED_EVENT,completed)
  },[])
  useEffect(() => {
    if (all.ready && !missingList && !inSync) router.replace(target, { scroll: false })
  }, [all.ready, missingList, inSync, target, router])

  useEffect(() => {
    if (panel === "delete") cancelDelete.current?.focus()
    else if (panel) field.current?.focus()
    else if (menuOpen) menu.current?.querySelector<HTMLButtonElement>("button")?.focus()
  }, [panel, menuOpen])

  useEffect(() => {
    if (!menuOpen && !panel) return
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return
      event.preventDefault()
      setMenuOpen(false)
      setPanel(null)
      returnFocus.current?.focus()
    }
    function outside(event: PointerEvent) {
      if (menuOpen && event.target instanceof Node && !menu.current?.contains(event.target) &&
          !optionsButton.current?.contains(event.target)) setMenuOpen(false)
    }
    document.addEventListener("keydown", escape)
    document.addEventListener("pointerdown", outside)
    return () => {
      document.removeEventListener("keydown", escape)
      document.removeEventListener("pointerdown", outside)
    }
  }, [menuOpen, panel])

  function close() {
    setPanel(null)
    setMenuOpen(false)
    returnFocus.current?.focus()
  }
  function open(kind: "create" | "rename" | "delete") {
    returnFocus.current = kind === "create" ? newButton.current : optionsButton.current
    setMenuOpen(false)
    setPanel(kind)
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = new FormData(event.currentTarget).get("name")
    if (typeof name !== "string" || !name.trim()) {
      field.current?.setCustomValidity(t(locale,"favoritesNameRequired"))
      field.current?.reportValidity()
      return
    }
    const id = crypto.randomUUID()
    if(scoutWorkspace.saveList(id,name)===false)return
    router.push(favoritesUrl(locale,[],id,catalog))
    close()
  }
  function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = new FormData(event.currentTarget).get("name")
    if (!active) return
    if (typeof name !== "string" || !name.trim()) {
      field.current?.setCustomValidity(t(locale,"favoritesNameRequired"))
      field.current?.reportValidity()
      return
    }
    if(scoutWorkspace.saveList(active.id,name)===false)return
    close()
  }

  return <>
    <div className={styles.toolbar}>
      <div className={styles.selection}>
        <label className="srOnly" htmlFor="favorite-list-select">{t(locale,"favoritesSelectList")}</label>
        <select id="favorite-list-select" ref={selector} value={active?.id ?? ""} disabled={!all.ready}
          title={active?.name ?? t(locale,"Favoritos")} onChange={event => {
            setMenuOpen(false); setPanel(null)
            const list = lists.find(item => item.id === event.target.value)
            router.push(favoritesUrl(locale,list?.players ?? all.slugs,list?.id,catalog), {scroll:false})
          }}>
          <option value="">{t(locale,"Favoritos")} ({all.slugs.length})</option>
          {lists.map(list => <option key={list.id} value={list.id}>{list.name} ({list.players.length})</option>)}
        </select>
        <Link className={`${styles.explore} uiButton uiButtonSecondary`} href={gameFavoritesExploreHref(locale, catalog, listId)}>{t(locale,"Explorar jogadores")}</Link>
        <button type="button" className={`${styles.newList} uiButtonPrimary`} ref={newButton} disabled={!all.ready || lists.length >= WORKSPACE_LIMIT}
          title={lists.length >= WORKSPACE_LIMIT ? t(locale,"favoritesListLimit",{count:WORKSPACE_LIMIT}) : undefined}
          aria-expanded={panel === "create"} aria-controls="favorite-list-editor" onClick={() => panel === "create" ? close() : open("create")}>
          {t(locale,"favoritesNewList")}
        </button>
      </div>
        <div className={styles.options}>
        <button type="button" ref={optionsButton} className={`${styles.optionsButton} dsButton-ghost`} aria-label={t(locale,"favoritesListOptions")}
          title={!active ? t(locale,"favoritesDefaultProtected") : undefined} disabled={!all.ready || !active}
          aria-haspopup="menu" aria-expanded={menuOpen} aria-controls="favorite-list-menu"
          onKeyDown={event => { if (event.key === "ArrowDown") { event.preventDefault(); returnFocus.current=optionsButton.current; setMenuOpen(true); setPanel(null) } }}
          onClick={() => { returnFocus.current=optionsButton.current; setPanel(null); setMenuOpen(!menuOpen) }}>⋯</button>
        {menuOpen && active && <div id="favorite-list-menu" ref={menu} className={styles.menu} role="menu"
          aria-label={t(locale,"favoritesListOptions")} onBlur={event => {
            if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false)
          }} onKeyDown={event => {
            const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button"))
            const index = items.indexOf(document.activeElement as HTMLButtonElement)
            const next = event.key === "Home" ? 0 : event.key === "End" ? items.length-1 :
              event.key === "ArrowDown" ? (index+1)%items.length : event.key === "ArrowUp" ? (index+items.length-1)%items.length : undefined
            if (next !== undefined) { event.preventDefault(); items[next]?.focus() }
          }}>
          <button role="menuitem" type="button" onClick={() => open("rename")}>{t(locale,"favoritesRenameList")}</button>
          <button role="menuitem" type="button" data-ui-variant="danger" onClick={() => open("delete")}>{t(locale,"favoritesDeleteList")}</button>
        </div>}
        </div>
    </div>
    {panel && <div id="favorite-list-editor" className={styles.editor}>
      {panel === "delete" && active ? <div role="group" aria-labelledby="favorite-list-delete-title">
        <p id="favorite-list-delete-title">{t(locale,"favoritesDeleteConfirm",{name:active.name})}</p>
        <p className={styles.explanation}>{t(locale,"favoritesDeleteEffect")}</p>
        <div className={styles.formActions}>
          <button type="button" className="uiButton uiButtonSecondary" ref={cancelDelete} onClick={close}>{t(locale,"favoritesCancel")}</button>
          <button type="button" data-ui-variant="danger" className="uiButton uiButtonDanger" onClick={() => {
            if(scoutWorkspace.removeList(active.id)===false)return; setPanel(null); setMenuOpen(false)
            selector.current?.focus(); router.replace(favoritesUrl(locale,all.slugs,undefined,catalog),{scroll:false})
          }}>{t(locale,"favoritesDeleteList")}</button>
        </div>
      </div> : panel !== "delete" && <form key={panel+active?.id} onSubmit={panel === "create" ? create : rename} className={styles.form}>
        <label htmlFor="favorite-list-name">{t(locale,panel === "create" ? "favoritesNewName" : "favoritesRenameList")}</label>
        <input ref={field} id="favorite-list-name" name="name" required maxLength={64} defaultValue={panel === "rename" ? active?.name : ""}
          onInput={event => event.currentTarget.setCustomValidity("")} />
        <div className={styles.formActions}>
          <button className="uiButton uiButtonPrimary">{t(locale,panel === "create" ? "favoritesCreate" : "favoritesSaveName")}</button>
          <button type="button" className="uiButton uiButtonSecondary" onClick={close}>{t(locale,"favoritesCancel")}</button>
        </div>
      </form>}
    </div>}
    {all.ready && missingList ? <div className={styles.empty}><p role="alert">{t(locale,"favoriteListUnavailable")}</p>
      <Link className="uiButton uiButtonSecondary" href={favoritesUrl(locale, all.slugs)}>{t(locale,"favoriteListChoose")}</Link></div>
      : !all.ready || !inSync ? <p className="playersEmpty" role="status">{t(locale,"Carregando seus favoritos locais…")}</p>
      : !slugs.length ? <div className={styles.empty}>
        <p>{t(locale,"favoritesEmptyList")}</p>
      </div> : <>
        <p className={styles.count}>{t(locale,"favoritesPlayerCount",{count:slugs.length,limit:FAVORITES_LIMIT})}</p>
        {children}
        {slugs.some(slug => !availableSlugs.includes(slug)) && <h2>{t(locale,"Jogadores indisponíveis")}</h2>}
        {slugs.filter(slug => !availableSlugs.includes(slug)).map(slug => <button className="paginationButton uiButtonDanger" key={slug} type="button"
          onClick={() => active ? scoutWorkspace.toggleListPlayer(active.id,slug) : all.toggle(slug)}
          aria-label={t(locale,"favoriteRemove",{name:slug})}>{t(locale,"Remover")} {slug}</button>)}
      </>}
  </>
}
