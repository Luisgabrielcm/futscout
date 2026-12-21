"use client"

import { t, type Locale } from "../../lib/i18n"


import Link from "next/link"
import { useState } from "react"
import PlayerFavoriteLists from "./PlayerFavoriteLists"
import { usePlayerSelections } from "./usePlayerSelections"
import { FAVORITES_LIMIT } from "../../lib/playerSelections"
import { compareHref, type ComparisonContext } from "../../lib/comparisonNavigation"
import { trackGrowthAction } from "../../lib/growthAnalytics"

export default function PlayerActions({ locale = "pt", slug, name, showDislike = false, context = "GAME", catalog, comparisonOnly = false }: { locale?: Locale; slug: string; name: string; showDislike?: boolean; context?: ComparisonContext; catalog?: string; comparisonOnly?: boolean }) {
  const favorites = usePlayerSelections("favorites")
  const comparison = usePlayerSelections("comparison")
  const dislikes = usePlayerSelections("dislikes")
  const disliked = dislikes.slugs.includes(slug)
  const [message, setMessage] = useState("")
  const favorite = favorites.slugs.includes(slug)
  const comparing = comparison.slugs.includes(slug)
  function toggle(kind: "favorites" | "comparison") {
    const result = (kind === "favorites" ? favorites : comparison).toggle(slug)
    if (result.status === "full") {
      setMessage(kind === "favorites" ? t(locale, "favoriteLimit", { count: FAVORITES_LIMIT })
        : t(locale, "Seleção cheia. Remova um jogador na página Comparar."))
    } else if (result.status === "invalid") {
      setMessage(t(locale, "Este identificador de jogador não pode ser selecionado."))
    } else {
      trackGrowthAction(`${kind === "favorites" ? "favorite" : "compare"}_${result.status === "added" ? "add" : "remove"}`)
      setMessage(result.persisted ? (result.status === "added" ? t(locale, "Jogador adicionado.") : t(locale, "Jogador removido."))
        : t(locale, "Alteração mantida apenas nesta sessão: armazenamento local indisponível."))
    }
  }
  return <div className="playerActions">
    <div className="playerActionButtons">
      {!comparisonOnly && <button type="button" disabled={!favorites.ready} aria-pressed={favorite}
        aria-label={t(locale, favorite ? "favoriteRemove" : "favoriteAdd", { name })}
        title={favorite ? t(locale, "Remover dos favoritos") : t(locale, "Adicionar aos favoritos")} onClick={() => toggle("favorites")}>
        {favorite ? t(locale, "★ Favorito") : t(locale, "☆ Favoritar")}
      </button>}
      <button type="button" disabled={!comparison.ready} aria-pressed={comparing}
        aria-label={t(locale, comparing ? "compareRemove" : "compareAdd", { name })}
        title={comparing ? t(locale, "Remover da comparação") : t(locale, "Selecionar para comparar")} onClick={() => toggle("comparison")}>
        {comparing ? t(locale, "✓ Selecionado") : t(locale, "Comparar")}
      </button>
      <PlayerFavoriteLists locale={locale} slug={slug} name={name} />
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
    {comparison.slugs.length > 0 && <Link href={compareHref(locale, comparison.slugs, { context, catalog })} data-growth-event="compare_open">
      {comparison.slugs.length === 2 ? t(locale, "Comparar agora →") : t(locale, "Seleção: 1/2 →")}
    </Link>}
    <span className="playerActionFeedback" role="status">{message}</span>
  </div>
}
