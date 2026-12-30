import "server-only"
import type { Locale } from "../../lib/i18n"
import type { CollectionPlayer } from "../../lib/playerCollection"
import PlayerCard from "./PlayerCard"

export default function CatalogPlayerCards({ locale, players, catalogContext }: {
  locale: Locale
  players: CollectionPlayer[]
  catalogContext: string
}) {
  return <>{players.map(player =>
    <PlayerCard key={player.id} {...player} locale={locale} catalogContext={catalogContext}
      club={player.club?.name ?? null} clubSlug={player.club?.slug}
      clubImageUrl={player.club?.imageUrl} clubAsset={player.club?.asset} />,
  )}</>
}
