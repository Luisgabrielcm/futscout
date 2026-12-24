import type { ReactNode } from "react"
import type { Locale } from "../../lib/i18n"
import type { PlayerRealLifeProfile } from "../../types/playerRealLife"
import { RealEconomicSummary } from "./PlayerRealMarketValue"
import PlayerImage from "./PlayerImage"
export default function PlayerRealLifeHeader({locale,player,economics}:{locale:Locale;player:PlayerRealLifeProfile;economics?:ReactNode}) {
  const renderHeader = (summary: ReactNode) => <header className="playerHeader gameProfileHeader playerRealLifeHeader" data-domain="real">
    <div className="realHeaderIdentityColumn"><div className="playerHeaderIdentity">
      <div className="playerHeaderPhoto"><PlayerImage locale={locale} src={player.imageUrl ?? undefined} alt={player.name} loading="eager" /></div>
      <div className="playerHeaderInfo"><h1>{player.name}</h1></div>
    </div></div>
    {summary}
  </header>
  return economics == null ? <RealEconomicSummary locale={locale} value={player.realMarketValue} renderHeader={renderHeader} /> : renderHeader(economics)
}
