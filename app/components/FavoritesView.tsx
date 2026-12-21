"use client"

import Link from "next/link"
import { useEffect, type FormEvent, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { t, localizedHref, type Locale } from "../../lib/i18n"
import { usePlayerSelections } from "./usePlayerSelections"
import { FAVORITES_LIMIT, playersHref } from "../../lib/playerSelections"
import { scoutWorkspace, useFavoriteLists } from "./useScoutWorkspace"
import { WORKSPACE_LIMIT, type ScoutContext } from "../../lib/scoutWorkspace"

function favoritesUrl(locale: Locale, slugs: string[], context: ScoutContext, list?: string, catalog?: string) {
  const [path,search] = playersHref("/favoritos",slugs).split("?")
  const query = new URLSearchParams(search)
  query.set("context",context)
  if (list) query.set("list",list)
  if (catalog) query.set("catalog",catalog)
  return localizedHref(locale,path + "?" + query)
}

export default function FavoritesView({ locale = "pt", requested, availableSlugs, context = "GAME", listId, catalog, children }: {
  locale?: Locale; requested: string[]; availableSlugs: string[]; context?: ScoutContext; listId?: string; catalog?: string; children?: ReactNode
}) {
  const all = usePlayerSelections("favorites")
  const lists = useFavoriteLists()
  const active = lists.find(list => list.id === listId)
  const slugs = active?.players ?? all.slugs
  const router = useRouter()
  const target = favoritesUrl(locale,slugs,context,active?.id,catalog)
  const inSync = (!listId || !!active) && slugs.join(",") === requested.join(",")
  const en = locale === "en"
  useEffect(() => {
    if (all.ready && !inSync) router.replace(target, { scroll: false })
  }, [all.ready, inSync, target, router])

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = new FormData(event.currentTarget).get("name")
    if (typeof name !== "string" || !name.trim()) return
    const id = crypto.randomUUID()
    scoutWorkspace.saveList(id,name)
    router.push(favoritesUrl(locale,[],context,id,catalog))
    event.currentTarget.reset()
  }
  function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = new FormData(event.currentTarget).get("name")
    if (active && typeof name === "string" && name.trim()) scoutWorkspace.saveList(active.id,name)
  }

  return <>
    <nav className="comparisonTabs" aria-label={en ? "Context" : "Contexto"}>
      {(["GAME","REAL"] as const).map(option => <Link key={option} href={favoritesUrl(locale,slugs,option,active?.id,catalog)}
        aria-current={option === context ? "page" : undefined}>{option === "GAME" ? "EA FC 27" : en ? "Real life" : "Vida real"}</Link>)}
    </nav>
    <nav className="comparisonTabs" aria-label={en ? "Favorite lists" : "Listas de favoritos"}>
      <Link href={favoritesUrl(locale,all.slugs,context,undefined,catalog)} aria-current={!active ? "page" : undefined}>{en ? "Favorites" : "Favoritos"}</Link>
      {lists.map(list => <Link key={list.id} prefetch={false} href={favoritesUrl(locale,list.players,context,list.id,catalog)}
        aria-current={list.id === active?.id ? "page" : undefined}>{list.name}</Link>)}
    </nav>
    {all.ready && (lists.length < WORKSPACE_LIMIT || active) && <details className="scoutDisclosure">
      <summary>{en ? "Manage lists" : "Gerenciar listas"}</summary>
      {lists.length < WORKSPACE_LIMIT && <form className="scoutInlineForm" onSubmit={create}>
        <label className="srOnly" htmlFor="favorite-list-new">{en ? "New list name" : "Nome da nova lista"}</label>
        <input id="favorite-list-new" name="name" placeholder={en ? "List name" : "Nome da lista"} required maxLength={64} />
        <button className="uiButton uiButtonSecondary">{en ? "Create list" : "Criar lista"}</button>
      </form>}
      {active && <div key={active.id} className="scoutInlineForm">
        <form className="scoutInlineForm" onSubmit={rename}>
          <label className="srOnly" htmlFor="favorite-list-rename">{en ? "Rename current list" : "Renomear lista atual"}</label>
          <input id="favorite-list-rename" name="name" defaultValue={active.name} required maxLength={64} />
          <button className="uiButton uiButtonSecondary">{en ? "Rename" : "Renomear"}</button>
        </form>
        <button className="uiButton uiButtonSecondary" type="button" onClick={() => scoutWorkspace.removeList(active.id)}>{en ? "Delete list" : "Excluir lista"}</button>
      </div>}
    </details>}
    {!all.ready || !inSync ? <p className="playersEmpty" role="status">{t(locale,"Carregando seus favoritos locais…")}</p>
      : !slugs.length ? <div className="playersEmpty">
        <h2>{active ? (en ? "Empty list" : "Lista vazia") : t(locale,"Nenhum favorito ainda")}</h2>
        <Link href={localizedHref(locale,"/jogadores?" + (catalog || "membershipContext=" + context))} className="backButton">{t(locale,"Explorar jogadores")}</Link>
      </div> : <>
        <p className="playersResultsSummary">{slugs.length}/{FAVORITES_LIMIT} {active ? active.name : t(locale,"Favoritos")}</p>
        <div className="playersPageGrid">{children}</div>
        {slugs.some(slug => !availableSlugs.includes(slug)) && <h2>{t(locale,"Jogadores indisponíveis")}</h2>}
        {slugs.filter(slug => !availableSlugs.includes(slug)).map(slug => <button className="paginationButton" key={slug} type="button"
          onClick={() => active ? scoutWorkspace.toggleListPlayer(active.id,slug) : all.toggle(slug)}
          aria-label={t(locale,"favoriteRemove",{name:slug})}>{t(locale,"Remover")} {slug}</button>)}
      </>}
  </>
}
