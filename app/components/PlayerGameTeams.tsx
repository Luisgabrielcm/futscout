import { confirmedEconomicFreeAgent } from "../../lib/publicEconomicOverlay"
import { gameTeamAssignment } from "../../lib/eaGameTeamAssignments"
import type { Locale } from "../../lib/i18n"
import { displayPosition } from "../../lib/i18n/presentation"
import { entityHref } from "../../lib/connectedNavigation"
import type { BoundClub } from "../../lib/jointTransferContexts"
import type { Player } from "../../types/player"
import ClubBadge from "./ClubBadge"
import LeagueLogo from "./LeagueLogo"
import { nativeClubAbsence1199 } from '../../lib/nativeClubAbsence1199'
import { nativeShirtNumber, profileBirthDate } from '../../lib/nativeFc27Profile'
import { nativeNationalTeams1199, nativeNationalShirt1199 } from '../../lib/nativeNationalShirts1199'
import { nativeCongoFlag } from '../../lib/nativeNationalityFlag'
import { gameLeagueAlternative } from '../../lib/gameLeagueAlternatives'
import { editorialLeaguePreview } from '../../lib/officialEditorialLeaguePreview'
import { recoveredClubCrest } from '../../lib/recoveredClubCrests'
import { PlayerNationalContext, TeamCompetition, TeamFields, TeamIdentity, TeamProvenance } from "./PlayerTeamDetails"


export default function PlayerGameTeams({ locale, player, provenance = false }: { locale: Locale; player: Player; provenance?: boolean }) {
  const pt = locale === "pt"
  const selectedClub = player.eaAvailability && player.nativeGameProfile?.gameClub
  const isFreeAgent = confirmedEconomicFreeAgent(player, "GAME")
  const selectedMembership = selectedClub || player.gameRosterMembership === "NG_FA"
  const game = selectedMembership ? undefined : player.transferContexts?.game
  const context = selectedMembership ? undefined : player.clubContexts?.game
  const club = game ? game.playingClub : context ? context.club : player.club
  const projected = game?.playingClub as BoundClub | null | undefined
  const sameClub = club != null && player.club != null && (club === player.club || ("id" in club && club.id != null && club.id === player.club.id))
  const league = projected?.league
  const leagueName = league?.name ?? (sameClub ? player.league : null)
  const clubHref = entityHref(locale, "clubes", projected?.slug ?? (sameClub ? player.club?.slug : null))
  const leagueHref = entityHref(locale, "ligas", league?.slug ?? (sameClub ? player.leagueSlug : null))
  const clubName = (selectedClub ? selectedClub.name : undefined) ?? club?.name ?? (isFreeAgent ? (pt ? "Agente livre" : "Free agent") : "—")
  const recoveredCrest = recoveredClubCrest(club && 'id' in club ? club.id : undefined,Boolean(sameClub && (player.club?.imageUrl || player.club?.asset)))
  const clubIdentity = <>{club && <ClubBadge locale={locale} name={clubName} src={recoveredCrest?.src ?? (sameClub ? player.club?.imageUrl : undefined)} asset={sameClub ? player.club?.asset : undefined} />}<strong>{clubName}</strong></>
  const leagueAlternative = gameLeagueAlternative(league?.id ?? (sameClub ? player.leagueId : undefined), Boolean(sameClub && player.leagueAsset))
  const leagueCredit = leagueAlternative ?? (player.leagueAsset?.identity.provider === 'fc27-reviewed-visual'
    ? gameLeagueAlternative(league?.id ?? (sameClub ? player.leagueId : undefined)) : undefined)
  const editorialLogo = leagueAlternative?.src ?? editorialLeaguePreview(league?.id ?? (sameClub ? player.leagueId : undefined), Boolean(player.leagueAsset))
  const leagueIdentity = leagueName ? <><LeagueLogo locale={locale} name={leagueName} logoUrl={editorialLogo} asset={sameClub ? player.leagueAsset : undefined} size="small" />{leagueName}</> : "—"
  const baselineTeams = nativeNationalTeams1199(player.nativeGameProfile, game)
  const nativeTeams = player.nativeGameProfile?.gameNationalTeams
  const teams = nativeTeams ?? game?.nationalTeams ?? baselineTeams
  const loan = player.nativeGameProfile?.gameLoan
  const clubAssignment = gameTeamAssignment(game, "club", projected?.eaId ?? undefined)
  const displayedClubEaId = selectedClub ? selectedClub.eaTeamId : game ? projected?.eaId : context ? context.club?.eaId : player.club?.eaId
  const projectedShirt = !displayedClubEaId || displayedClubEaId === player.club?.eaId ? player.clubShirtNumber : undefined
  const shirt = isFreeAgent ? undefined : selectedClub ? nativeShirtNumber(player.nativeGameProfile, displayedClubEaId) ?? projectedShirt
    : clubAssignment?.shirt ?? nativeShirtNumber(player.nativeGameProfile, displayedClubEaId) ?? projectedShirt
  const noBaselineClub = !club && nativeClubAbsence1199(player.nativeGameProfile, displayedClubEaId, game)
  const clubPosition = clubAssignment?.position ?? (club || selectedClub ? player.position : undefined)
  const national = teams.map(team => {
    const assigned = gameTeamAssignment(game, "national", team.eaTeamId)
    const nativeShirt = nativeTeams?.find(row => row.eaTeamId === team.eaTeamId)?.shirt
    const olderShirt = nativeNationalShirt1199(player.nativeGameProfile, team.eaTeamId, game)
    const number = nativeShirt ?? assigned?.shirt ?? olderShirt
    return {
      id: team.eaTeamId, name: team.name,
      verifiedCode: team.name === "Congo" ? nativeCongoFlag(player.nativeGameProfile?.eaId, player.dateOfBirth) : undefined,
      shirt: number == null ? undefined : { value: number, source: nativeShirt == null && olderShirt === number ? "FC27 · 1199" : undefined },
      position: { value: displayPosition(assigned?.position ?? player.position, locale),
        source: assigned?.position ? undefined : pt ? "Posição principal de referência" : "Primary position reference" },
    }
  })


  if (provenance) return <>
    <TeamProvenance locale={locale} club={clubName} teams={national} />
    {recoveredCrest && <p>{pt ? "Escudo" : "Crest"} · {recoveredCrest.attribution} · <a href={recoveredCrest.sourceUrl}>{pt ? "Fonte" : "Source"}</a> · <a href={recoveredCrest.licenseUrl}>{recoveredCrest.license}</a></p>}
    {leagueCredit?.attribution && <p>{leagueCredit.attribution} · <a href={leagueCredit.sourceUrl}>{pt ? "Fonte" : "Source"}</a> · <a href={leagueCredit.licenseUrl}>{leagueCredit.license}</a></p>}
  </>

  return <section className="profileSection gameTeams" aria-labelledby="game-teams-title">
    <h2 id="game-teams-title">{pt ? "Onde joga e posições" : "Teams and positions"}</h2>
    <div className="playerTeamGrid">
      <div>
        <h3>{pt ? "Clube" : "Club"}</h3>
        <TeamIdentity href={clubHref}>{clubIdentity}</TeamIdentity>
        <TeamFields locale={locale} position={clubPosition ? { value: displayPosition(clubPosition, locale) } : undefined}
          shirt={shirt !== undefined ? { value: shirt } : noBaselineClub ? { value: pt ? "Não se aplica" : "Not applicable" } : undefined} />
        {loan && <dl className="gameTeamFields"><div><dt>{pt ? 'Clube cedente' : 'Loaned from'}</dt><dd>{loan.parent.name}</dd></div>
          <div><dt>{pt ? 'Empréstimo até' : 'Loan ends'}</dt><dd>{profileBirthDate(loan.until, locale)}</dd></div></dl>}
        <TeamCompetition label={pt ? "Liga" : "League"}><TeamIdentity href={leagueHref}>{leagueIdentity}</TeamIdentity></TeamCompetition>
      </div>
      <PlayerNationalContext locale={locale} nationality={player.nationality} teams={national} game />
    </div>
  </section>
}
