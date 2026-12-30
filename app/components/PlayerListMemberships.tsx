"use client"

import { useRef } from "react"
import Link from "next/link"
import { useDismissiblePlayerMenu } from "./useDismissiblePlayerMenu"
import type { Locale } from "../../lib/i18n"
import { gameFavoritesHref } from "../../lib/favoritesNavigation"
import { useFavoriteLists } from "./useScoutWorkspace"

export default function PlayerListMemberships({ locale, slug }: { locale: Locale; slug: string }) {
  const lists = useFavoriteLists().filter(list => list.players.includes(slug))
  const disclosure = useRef<HTMLDetailsElement>(null)

  useDismissiblePlayerMenu(disclosure, lists.length > 0)
  if (!lists.length) return null
  return <details ref={disclosure} className="playerMembershipLists scoutDisclosure"
   >
    <summary>{locale === "pt" ? "Listas" : "Lists"}</summary>
    <div className="playerMembershipPanel"><ul>{lists.map(list => <li key={list.id}>
      <Link prefetch={false} href={gameFavoritesHref(locale, list.players, list.id)}>{list.name}</Link>
    </li>)}</ul></div>
  </details>
}
