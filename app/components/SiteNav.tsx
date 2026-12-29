"use client"

import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { useEffect, useMemo, useRef, useState } from "react"
import { scoutWorkspace, useScoutWorkspace } from "./useScoutWorkspace"
import { parseWorkspace, resumeWorkspaceArea, workspaceRoute, type WorkspaceArea } from "../../lib/scoutWorkspace"
import { playerCatalogContext } from "../../lib/connectedNavigation"
import { usePlayerSelections } from "./usePlayerSelections"
import { parseRecentPlayers, RECENT_PLAYERS_KEY } from "../../lib/recentPlayers"
import { t, localizedHref, localeTags, type LocaleProps } from "../../lib/i18n"
import { switchLanguageHref, type Locale } from "../../lib/i18n/config"
import { persistLocalePreference } from "../../lib/i18n/browser"
import { clubText } from "../../lib/i18n/clubExperience"
import { confederationText } from "../../lib/i18n/gameConfederations"

const links = [
  ["/", "Início"], ["/jogadores", "Jogadores"], ["/clubes", "Clubes"],
  ["/ligas", "Ligas"], ["/comparar", "Comparar"], ["/favoritos", "Favoritos"],
] as const

export default function SiteNav({ locale = "pt", nationalTeamsEnabled = false }: LocaleProps & { nationalTeamsEnabled?: boolean } = {}) {
  const pathname = usePathname()
  const query = useSearchParams().toString()
  const workspace = useScoutWorkspace()
  const comparison = usePlayerSelections("comparison")
  const comparisonReady = comparison.slugs.length === 2
  const currentRoute = useMemo(() => workspaceRoute(pathname + "?" + query), [pathname, query])
  useEffect(() => {
    try {
      const imported = "futscout:workspace-recent-imported:v1"
      if (!sessionStorage.getItem(imported)) {
        if (!parseWorkspace(scoutWorkspace.snapshot()).history.length) {
          const recent = parseRecentPlayers(sessionStorage.getItem(RECENT_PLAYERS_KEY))
          for (const player of recent.reverse()) scoutWorkspace.visit("/jogadores/" + player.slug)
        }
        sessionStorage.setItem(imported,"1")
      }
    } catch { /* History still works in memory when browser storage is blocked. */ }
    scoutWorkspace.visit(pathname + (query ? "?" + query : ""))
  },[pathname,query])

  function destination(path: string) {
    if (path === "/") return localizedHref(locale,path)
    // The menu opens the introduction; explicit squad links still resume editors.
    if (path === "/elencos") return localizedHref(locale,"/elencos?context=GAME")
    if (path !== "/comparar") return localizedHref(locale,resumeWorkspaceArea(workspace,path as WorkspaceArea))
    const context = currentRoute?.context ?? workspace.context
    const scopedWorkspace = { ...workspace, context }
    const route = currentRoute?.area === "/comparar" ? currentRoute.href : resumeWorkspaceArea(scopedWorkspace,path)
    const url = new URL(route,"https://futscout.invalid")
    url.searchParams.set("context",context)
    if (comparison.ready && (comparison.slugs.length || url.searchParams.has("players"))) url.searchParams.set("players",comparison.slugs.join(","))
    const currentCatalog = currentRoute?.area === "/jogadores" && currentRoute.root
      ? playerCatalogContext(query) : playerCatalogContext(new URLSearchParams(query).get("catalog"))
    if (currentCatalog) url.searchParams.set("catalog",currentCatalog)
    else if (!url.searchParams.has("catalog")) {
      const search = resumeWorkspaceArea(scopedWorkspace,"/jogadores").split("?")[1]
      if (search) url.searchParams.set("catalog",search)
    }
    return localizedHref(locale,url.pathname + url.search)
  }
  const [openedPath, setOpenedPath] = useState<string | null>(null)
  const comparisonDestination = destination("/comparar")
  const menuButton = useRef<HTMLButtonElement>(null)
  const open = openedPath === pathname
  function chooseLanguage(next: Locale, event: React.MouseEvent<HTMLAnchorElement>) {
    persistLocalePreference(next)
    // Preserve the exact current query and fragment, including unsaved URL selections.
    event.currentTarget.href = switchLanguageHref(next, window.location.pathname, window.location.search, window.location.hash)
  }
  return <header className={`siteNav${comparisonReady ? " siteNavCompareReady" : ""}`} onKeyDown={(event) => {
    if (event.key === "Escape" && open) {
      setOpenedPath(null)
      menuButton.current?.focus()
    }
  }}>
    <div className="siteNavTop">
      <Link className="siteBrand" href={localizedHref(locale, "/")} onClick={() => setOpenedPath(null)} aria-label={t(locale, "FutScout — início")}>
        <span className="logoF" aria-hidden="true">F</span><span>FUT<span className="green">SCOUT</span></span>
      </Link>
      <nav className="languageSwitch" aria-label={t(locale, "selectLanguage")}>
        {(["pt", "en"] as const).map((next) =>
          <a key={next} href={switchLanguageHref(next, pathname, query)} hrefLang={localeTags[next]}
            lang={localeTags[next]} aria-current={locale === next ? "true" : undefined}
            onClick={(event) => chooseLanguage(next, event)}>{next.toUpperCase()}</a>
        )}
      </nav>
      <button ref={menuButton} className="mobileMenuButton" type="button" aria-controls="site-navigation"
        aria-expanded={open} onClick={() => setOpenedPath(open ? null : pathname)}>
        {t(locale, open ? "Fechar menu" : "Abrir menu")}
      </button>
      {comparisonReady && <div className="mobileCompareSlot">
        <Link className="mobileCompareLink" href={comparisonDestination} prefetch={false}
          aria-current={pathname === localizedHref(locale,"/comparar") ? "page" : undefined}
          data-growth-event="compare_open" onClick={() => setOpenedPath(null)}>
          {t(locale, "Comparar")} (2)
        </Link>
      </div>}
    </div>
    <nav id="site-navigation" className={`siteNavLinks ${open ? "isOpen" : ""}`} aria-label={t(locale, "Navegação principal")}>
      {links.map(([path, label]) => {
        const href = localizedHref(locale, path)
        const active = path === "/" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`)
        return <Link key={href} href={path === "/comparar" ? comparisonDestination : destination(path)} prefetch={false} aria-current={active ? "page" : undefined}
          className={path === "/comparar" ? "siteNavCompareLink" : undefined}
          data-growth-event={path === "/comparar" && comparisonReady ? "compare_open" : undefined}
          onClick={() => setOpenedPath(null)}>{t(locale, label)}</Link>
      })}
      <Link href={localizedHref(locale,"/historico")}
        aria-current={pathname === localizedHref(locale,"/historico") ? "page" : undefined}
        onClick={() => setOpenedPath(null)}>{locale === "en" ? "History" : "Histórico"}</Link>
      <span className="siteNavUnavailable">{t(locale, "Scout IA")} <small>{t(locale, "Em breve")}</small></span>
      <Link href={destination("/confederacoes")} prefetch={false}
        aria-current={pathname.startsWith(localizedHref(locale, "/confederacoes")) ? "page" : undefined}
        onClick={() => setOpenedPath(null)}>{confederationText(locale, "title")}</Link>
      <Link href={destination("/selecoes")} prefetch={false}
        aria-current={pathname === localizedHref(locale, "/selecoes") || pathname.startsWith(`${localizedHref(locale, "/selecoes")}/`) ? "page" : undefined}
        onClick={() => setOpenedPath(null)}>{clubText(locale, "countries")}</Link>
      {nationalTeamsEnabled && <Link href={destination("/selecoes-nacionais")} prefetch={false}
        aria-current={pathname.startsWith(localizedHref(locale, "/selecoes-nacionais")) ? "page" : undefined}
        onClick={() => setOpenedPath(null)}>{locale === "pt" ? "Seleções" : "National teams"}</Link>}
      <Link href={destination("/elencos")} prefetch={false}
        aria-current={pathname === localizedHref(locale, "/elencos") ? "page" : undefined}
        onClick={() => setOpenedPath(null)}>{t(locale, "Elencos")}</Link>
    </nav>
  </header>
}
