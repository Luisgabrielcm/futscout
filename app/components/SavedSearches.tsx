"use client"

import Link from "next/link"
import type { FormEvent } from "react"
import { localizedHref, type Locale } from "../../lib/i18n"
import { savedSearchQuery, WORKSPACE_LIMIT } from "../../lib/scoutWorkspace"
import { scoutWorkspace, useScoutWorkspace } from "./useScoutWorkspace"

export default function SavedSearches({ locale, query }: { locale: Locale; query: string }) {
  const { searches } = useScoutWorkspace()
  const en = locale === "en"
  const canonical = savedSearchQuery(query)
  const saved = searches.find(item => item.query === canonical)

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const name = new FormData(form).get("name")
    if (typeof name !== "string" || !name.trim()) return
    if(scoutWorkspace.saveSearch(saved?.id ?? crypto.randomUUID(),name,canonical)===false)return
    form.reset()
  }

  return <details className="scoutDisclosure savedSearches">
    <summary>{en ? "Saved searches" : "Buscas salvas"}{searches.length > 0 && " · " + searches.length}</summary>
    {(searches.length < WORKSPACE_LIMIT || saved) && <form className="scoutInlineForm" onSubmit={save}>
      <label className="srOnly" htmlFor="saved-search-name">{en ? "Search name" : "Nome da busca"}</label>
      <input id="saved-search-name" name="name" required maxLength={64} defaultValue={saved?.name} placeholder={en ? "Search name" : "Nome da busca"} />
      <button className="uiButton uiButtonSecondary" type="submit">{en ? "Save current search" : "Salvar busca atual"}</button>
    </form>}
    {searches.length > 0 && <ul className="scoutItems">{searches.map(item => <li key={item.id}>
      <Link prefetch={false} href={localizedHref(locale,"/jogadores?" + item.query)}>{item.name}</Link>
      <button type="button" className="scoutRemove" aria-label={(en ? "Remove " : "Remover ") + item.name}
        onClick={() => scoutWorkspace.removeSearch(item.id)}>×</button>
    </li>)}</ul>}
  </details>
}
