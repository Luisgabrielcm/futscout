"use client"

import Link from "next/link"
import { localeTags, localizedHref, type Locale } from "../../lib/i18n"
import { workspaceRoute } from "../../lib/scoutWorkspace"
import { scoutWorkspace, useScoutWorkspace } from "./useScoutWorkspace"

const sections: Record<string,[string,string]> = {
  "/jogadores":["Jogadores","Players"], "/clubes":["Clubes","Clubs"], "/ligas":["Ligas","Leagues"],
  "/selecoes":["Países e seleções","Countries and national teams"], "/selecoes-nacionais":["Seleções","National teams"],
  "/comparar":["Comparar","Compare"], "/favoritos":["Favoritos","Favorites"],
}

export default function ScoutHistory({ locale }: { locale: Locale }) {
  const { history, lists } = useScoutWorkspace()
  const en = locale === "en"
  const format = new Intl.DateTimeFormat(localeTags[locale],{ dateStyle:"short",timeStyle:"short" })
  if (!history.length) return <p className="playersEmpty">{en ? "No history yet" : "Histórico vazio"}</p>
  return <section aria-label={en ? "Browsing history" : "Histórico de navegação"}>
    <button className="uiButton uiButtonSecondary" type="button" onClick={scoutWorkspace.clearHistory}>{en ? "Clear history" : "Limpar histórico"}</button>
    <ul className="scoutItems scoutHistory">{history.map(item => {
      const route = workspaceRoute(item.href)
      if (!route) return null
      const query = new URLSearchParams(item.href.split("?")[1])
      const slug = route.path.split("/")[2]
      const collection = route.area === "/favoritos" ? lists.find(list => list.id === query.get("list"))?.name : ""
      const name = slug ? slug.replace(/(^|-)([a-z])/g,(_,separator,letter) => (separator ? " " : "") + letter.toUpperCase()) : ""
      const detail = name || collection || query.get("search") || query.get("q")
      const heading = sections[route.area]?.[en ? 1 : 0]
      return <li key={item.href}>
        <Link prefetch={false} href={localizedHref(locale,item.href)}>{heading}{detail && " · " + detail}</Link>
        <span>{route.context === "REAL" ? (en ? "Real life" : "Vida real") : "EA FC 27"}</span>
        <time dateTime={new Date(item.at).toISOString()}>{format.format(new Date(item.at))}</time>
      </li>
    })}</ul>
  </section>
}
