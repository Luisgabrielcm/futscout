"use client"

import { t, type Locale } from "../../lib/i18n"


import { useState, type CSSProperties } from "react"
import Link from "next/link"
import PlayerFavoriteLists from "./PlayerFavoriteLists"
import PlayerListMemberships from "./PlayerListMemberships"
import styles from "./PlayerActions.module.css"
import { buttonClass } from "./UiButton"
import { usePlayerMarked } from "./usePlayerSelections"
import { FAVORITES_LIMIT } from "../../lib/playerSelections"
import { trackGrowthAction } from "../../lib/growthAnalytics"
import { scoutWorkspace, useFavoriteLists } from "./useScoutWorkspace"
import type { FavoriteListIntent } from "../../lib/favoriteListNavigation"

export default function PlayerActions({ locale = "pt", slug, name, showDislike = false, comparisonOnly = false, showLists = true, comparisonHref, comparisonReplacement, favoriteListId }: { locale?: Locale; slug: string; name: string; showDislike?: boolean; comparisonOnly?: boolean; showLists?: boolean; comparisonHref?: string | null; comparisonReplacement?: string; favoriteListId?: FavoriteListIntent }) {
  const favorites = usePlayerMarked("favorites", slug, !comparisonOnly)
  const comparison = usePlayerMarked("comparison", slug)
  const dislikes = usePlayerMarked("dislikes", slug, showDislike)
  const disliked = dislikes.marked
  const [feedback, setFeedback] = useState<{ text: string; listId?: string | null }>({ text: "" })
  const setMessage = (text: string) => setFeedback({ text })
  const lists = useFavoriteLists()
  const destination = favoriteListId !== undefined
  const list = lists.find(item => item.id === favoriteListId)
  const favorite = favorites.marked
  const inList = !!list?.players.includes(slug)
  const comparing = comparison.marked
  const actionCount = Number(!comparisonOnly) + Number(!comparisonOnly && destination) +
    Number(comparisonHref === undefined || !!comparisonHref) + Number(showLists && !destination) + Number(showDislike)
  const geometry = { "--player-action-count": Math.max(1, actionCount), "--player-action-columns": Math.max(1, Math.min(4, actionCount)),
    "--player-action-mobile-columns": Math.max(1, Math.min(2, actionCount)) } as CSSProperties
  function toggleList() {
    if (!list) { setFeedback({ text: t(locale, "favoriteListUnavailable"), listId: favoriteListId }); return }
    const result = scoutWorkspace.setListPlayer(list.id, slug, !inList)
    if(result.status==='auth_required')return
    const text = result.status === "added" || result.status === "removed"
      ? t(locale, result.status === "added" ? "favoriteListAdded" : "favoriteListRemoved", { name: list.name })
      : result.status === "full" ? t(locale, "favoriteListFull", { name: list.name, count: FAVORITES_LIMIT })
      : result.status === "error" ? t(locale, "favoriteListWriteFailed")
      : result.status === "unchanged" ? "" : t(locale, "favoriteListUnavailable")
    setFeedback({ text, listId: list.id })
  }
  function toggle(kind: "favorites" | "comparison") {
    const result = (kind === "favorites" ? favorites : comparison).toggle(slug)
    if(result.status==='auth_required')return
    if (result.status === "full") {
      setMessage(kind === "favorites" ? t(locale, "favoriteLimit", { count: FAVORITES_LIMIT })
        : (locale === 'pt' ? 'Dois jogadores selecionados. Use Trocar jogador para substituir um.' : 'Two players selected. Use Change player to replace one.'))
    } else if (result.status === "invalid") {
      setMessage(t(locale, "Este identificador de jogador não pode ser selecionado."))
    } else {
      trackGrowthAction(`${kind === "favorites" ? "favorite" : "compare"}_${result.status === "added" ? "add" : "remove"}`)
      setMessage(result.persisted ? kind === "favorites"
        ? t(locale, result.status === "added" ? "favoriteGeneralAdded" : "favoriteGeneralRemoved")
        : (result.status === "added" ? (result.slugs.length === 2
          ? (locale === 'pt' ? 'Dois jogadores selecionados. Compare agora.' : 'Two players selected. Compare now.')
          : (locale === 'pt' ? 'Primeiro jogador selecionado. Escolha o segundo.' : 'First player selected. Choose the second.')) : t(locale, "Jogador removido."))
        : t(locale, "Alteração mantida apenas nesta sessão: armazenamento local indisponível."))
    }
  }
  return <div className={`playerActions ${styles.actions}`} style={geometry}>
    <div className={`playerActionButtons ${styles.buttons}`}>
      {!comparisonOnly && <button className={buttonClass(favorite ? "danger" : "secondary", "normal", styles.primaryAction)} type="button" disabled={!favorites.ready} aria-pressed={favorite}
        aria-label={t(locale, favorite ? "favoriteRemove" : "favoriteAdd", { name })}
        title={favorite ? t(locale, "Remover dos favoritos") : t(locale, "Adicionar aos favoritos")}
        onClick={() => toggle("favorites")}>
        {favorite ? t(locale, "★ Favorito") : t(locale, "☆ Favoritar")}
      </button>}
      {!comparisonOnly && destination && <button className={buttonClass(inList ? "danger" : "primary", "normal", styles.primaryAction)} type="button" disabled={!favorites.ready || !list} aria-pressed={inList}
        aria-label={list ? t(locale, inList ? "favoriteListRemovePlayer" : "favoriteListAddPlayer", { player: name, name: list.name }) : t(locale, "favoriteListUnavailable")}
        title={list?.name ?? t(locale, "favoriteListUnavailable")}
        onClick={event => { if (event?.detail > 1) return; toggleList() }}>
        {inList ? (locale === "pt" ? "✓ Adicionado" : "✓ Added") : (locale === "pt" ? "+ Adicionar" : "+ Add")}
      </button>}
      {comparisonHref === undefined ? <button className={buttonClass("selection", "normal", styles.primaryAction)} type="button" disabled={!comparison.ready} aria-pressed={comparing}
        aria-label={t(locale, comparing ? "compareRemove" : "compareAdd", { name })}
        title={comparing ? t(locale, "Remover da comparação") : t(locale, "Selecionar para comparar")} onClick={() => toggle("comparison")}>
        {t(locale, "Comparar")}
      </button> : comparisonHref ? <Link className={`${styles.primaryAction} playerActionCompareLink`} prefetch={false}
        href={comparisonHref} aria-label={comparisonReplacement ? (locale === 'pt' ? `Trocar ${comparisonReplacement} por ${name}` : `Replace ${comparisonReplacement} with ${name}`) : t(locale, "compareAdd", { name })}>
        {comparisonReplacement ? (locale === 'pt' ? 'Trocar' : 'Replace') : t(locale, "Comparar")}</Link> : null}
      {showLists && !destination && <PlayerFavoriteLists locale={locale} slug={slug} name={name} />}
      {showDislike && <button type="button" disabled={!dislikes.ready} aria-pressed={disliked}
        onClick={() => {
          const result = dislikes.toggle(slug)
          if (result.status === "full" || result.status === "invalid") {
            setMessage(locale === "pt" ? "Não foi possível registrar a reação." : "Could not record the reaction.")
          } else {
            setMessage(disliked ? (locale === "pt" ? "Reação removida." : "Reaction removed.") :
              (locale === "pt" ? "Reação registrada neste navegador." : "Reaction recorded in this browser."))
          }
        }}>
        {locale === "pt" ? "Não gostei" : "Dislike"}
      </button>}
    </div>

    {showLists && <div className="playerMembershipSlot"><PlayerListMemberships locale={locale} slug={slug} /></div>}
    <span className="playerActionFeedback" role="status">{feedback.listId !== undefined && feedback.listId !== list?.id ? "" : feedback.text}</span>
  </div>
}
