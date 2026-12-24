import "server-only"
import type { Locale } from "../../lib/i18n"
import type { Player } from "../../types/player"
import PlayerCard from "./PlayerCard"

export default function CatalogPlayerCards({ locale, players, catalogContext }: {
  locale: Locale
  players: Player[]
  catalogContext: string
}) {
  return <>{players.map(player =>
    <PlayerCard
      key={player.id}
      locale={locale}
      id={player.id}
      slug={player.slug}
      catalogContext={catalogContext}
      name={player.name}
      age={player.age}
      position={player.position}
      secondaryPosition={player.secondaryPosition}
      secondaryPositions={player.secondaryPositions}
      nationality={player.nationality}
      image={player.image}
      baseOverall={player.baseOverall}
      potential={player.potential}
      club={player.club?.name ?? null}
      clubAsset={player.club?.asset}
      clubShirtNumber={player.clubShirtNumber}
      clubShirtRosterVersion={player.clubShirtRosterVersion}
      league={player.league}
      leagueAsset={player.leagueAsset}
      leagueLogoUrl={player.leagueLogoUrl}
      transferContexts={player.transferContexts}
      clubContexts={player.clubContexts}
      transferContext={player.transferContext}
      gameRosterMembership={player.gameRosterMembership}
      gameSalaryZero={player.gameSalaryZero}
      wage={player.wage}
      careerEconomicCells={player.careerEconomicCells}
      reviewedRealMarket={player.reviewedRealMarket}
      gameMarketReference={player.gameMarketReference}
      marketValue={player.marketValue}
    />,
  )}</>
}
