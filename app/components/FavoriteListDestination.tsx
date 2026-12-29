"use client"

import Link from "next/link"
import { t, type Locale } from "../../lib/i18n"
import { gameFavoritesHref } from "../../lib/favoritesNavigation"
import type { FavoriteListIntent } from "../../lib/favoriteListNavigation"
import { useFavoriteLists } from "./useScoutWorkspace"
import { useHydrationReady } from "./useHydrationReady"
import styles from "./FavoriteListDestination.module.css"

export default function FavoriteListDestination({ locale, listId, catalog, context = "GAME" }: {
  locale: Locale; listId: FavoriteListIntent; catalog?: string; context?: "GAME" | "REAL"
}) {
  const lists = useFavoriteLists(), ready = useHydrationReady()
  if (listId === undefined) return null
  const list = lists.find(item => item.id === listId)
  return <aside className={styles.banner} aria-label={t(locale, "favoriteListAdd")}>
    <p role="status">{!ready ? t(locale, "favoriteListLoading") : list && context === "GAME"
      ? t(locale, "favoriteListDestination", { name: list.name }) : t(locale, "favoriteListUnavailable")}</p>
    {ready && <Link className="uiButton uiButtonSecondary" prefetch={false}
      href={gameFavoritesHref(locale, list?.players ?? [], list?.id, catalog)}>
      {list ? t(locale, "favoriteListReturn", { name: list.name }) : t(locale, "favoriteListChoose")}
    </Link>}
  </aside>
}
