import type { ReactNode } from "react"
import type { Locale } from "../../lib/i18n"
import type { PlayerRealLifeProfile } from "../../types/playerRealLife"
import { RealEconomicSummary } from "./PlayerRealMarketValue"
import PlayerImage from "./PlayerImage"
export default function PlayerRealLifeHeader({locale,player,economics}:{locale:Locale;player:PlayerRealLifeProfile;economics?:ReactNode}) {
  const renderHeader = (summary: ReactNode, details?: ReactNode) => <><header className="playerHeader gameProfileHeader playerRealLifeHeader" data-domain="real">
    <div className="realHeaderIdentityColumn"><div className="playerHeaderIdentity">
      <div className="playerHeaderPhoto"><PlayerImage locale={locale} src={player.imageUrl ?? undefined} alt={player.name} /></div>
      <div className="playerHeaderInfo"><h1>{player.name}</h1></div>
    </div></div>
    {summary}
  </header>{details}</>
  return economics == null ? <RealEconomicSummary locale={locale} value={player.realMarketValue} renderHeader={renderHeader} /> : renderHeader(economics)
}
