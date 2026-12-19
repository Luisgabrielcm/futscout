import { confirmedEconomicFreeAgent } from "../../lib/publicEconomicOverlay"
import { gameTeamAssignment } from "../../lib/eaGameTeamAssignments"
import type { Locale } from "../../lib/i18n"
import { getCountryFlag } from "../../lib/countryFlags"
import { displayPosition } from "../../lib/i18n/presentation"
import { entityHref, nationalityHref } from "../../lib/connectedNavigation"
import type { BoundClub } from "../../lib/jointTransferContexts"
import type { Player } from "../../types/player"
import Link from "next/link"
import ClubBadge from "./ClubBadge"
import GameNationalIdentity from "./GameNationalIdentity"
import LeagueLogo from "./LeagueLogo"
import { nativeClubAbsence1199 } from '../../lib/nativeClubAbsence1199'
import { nativeShirtNumber, profileBirthDate } from '../../lib/nativeFc27Profile'
import { nativeNationalTeams1199, nativeNationalShirt1199 } from '../../lib/nativeNationalShirts1199'
import { nativeCongoFlag } from '../../lib/nativeNationalityFlag'
import { gameLeagueAlternative } from '../../lib/gameLeagueAlternatives'
import { editorialLeaguePreview } from '../../lib/officialEditorialLeaguePreview'
import { recoveredClubCrest } from '../../lib/recoveredClubCrests'

// FIFA member-association affiliation. This never supplies player membership.
const confederationNames = { CAF: "Confederação Africana de Futebol", UEFA: "União das Associações Europeias de Futebol" }

const confederations: Record<string, string> = {
  EG: "CAF", MA: "CAF", SN: "CAF", DZ: "CAF", TN: "CAF", GH: "CAF", NG: "CAF", CM: "CAF", CI: "CAF", ZA: "CAF",
  FR: "UEFA", ES: "UEFA", DE: "UEFA", IT: "UEFA", PT: "UEFA", NL: "UEFA", BE: "UEFA", NO: "UEFA", SE: "UEFA",
  DK: "UEFA", HR: "UEFA", RS: "UEFA", CH: "UEFA", AT: "UEFA", PL: "UEFA", CZ: "UEFA", UA: "UEFA", TR: "UEFA",
  "GB-ENG": "UEFA", "GB-SCT": "UEFA", "GB-WLS": "UEFA", "GB-NIR": "UEFA", IE: "UEFA",
  BR: "CONMEBOL", AR: "CONMEBOL", UY: "CONMEBOL", CO: "CONMEBOL", CL: "CONMEBOL", EC: "CONMEBOL",
  US: "Concacaf", MX: "Concacaf", CA: "Concacaf", JP: "AFC", KR: "AFC", AU: "AFC", SA: "AFC", NZ: "OFC",
}

export default function PlayerGameTeams({ locale, player }: { locale: Locale; player: Player }) {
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
  const shirt = isFreeAgent ? undefined : selectedClub ? nativeShirtNumber(player.nativeGameProfile, displayedClubEaId) ?? undefined : clubAssignment?.shirt ?? nativeShirtNumber(player.nativeGameProfile, displayedClubEaId) ?? undefined
  const noBaselineClub = !club && nativeClubAbsence1199(player.nativeGameProfile, displayedClubEaId, game)
  const fields = (position?: string, shirt?: number, noClub = false) => <dl className="gameTeamFields">
    <div><dt>{pt ? "Camisa" : "Shirt"}</dt><dd>{shirt ?? (noClub ? (pt ? "Não se aplica · sem clube no elenco 1199" : "Not applicable · no club in roster 1199") : "—")}</dd></div>
    <div><dt>{pt ? "Posição" : "Position"}</dt><dd>{position ?? "—"}</dd></div>
  </dl>

  return <section className="profileSection gameTeams" aria-labelledby="game-teams-title">
    <h2 id="game-teams-title">{pt ? "Onde joga e posições" : "Teams and positions"}</h2>
    <div className="gameProfileColumns">
      <div>
        <h3>{pt ? "Clube" : "Club"}</h3>
        {clubHref ? <Link className="gameTeamIdentity" href={clubHref}>{clubIdentity}</Link> : <div className="gameTeamIdentity">{clubIdentity}</div>}
        {recoveredCrest && <small className="nativePhotoCredit">{pt?'Escudo':'Crest'}: {recoveredCrest.attribution} · <a href={recoveredCrest.sourceUrl}>{pt?'Fonte':'Source'}</a> · <a href={recoveredCrest.licenseUrl}>{recoveredCrest.license}</a></small>}
        {fields(clubAssignment?.position ? displayPosition(clubAssignment.position, locale) : undefined, shirt, noBaselineClub)}
        {loan && <dl className="gameTeamFields"><div><dt>{pt ? 'Clube cedente' : 'Loaned from'}</dt><dd>{loan.parent.name}</dd></div>
          <div><dt>{pt ? 'Empréstimo até' : 'Loan ends'}</dt><dd>{profileBirthDate(loan.until, locale)}</dd></div></dl>}
        <div className="gameTeamCompetition"><span>{pt ? "Liga" : "League"}</span>
          {leagueHref ? <Link className="gameTeamIdentity" href={leagueHref}>{leagueIdentity}</Link> : <span className="gameTeamIdentity">{leagueIdentity}</span>}
        </div>
        {leagueCredit?.attribution && <small className="nativePhotoCredit">{leagueCredit.attribution} · <a href={leagueCredit.sourceUrl}>{pt ? "Fonte" : "Source"}</a> · <a href={leagueCredit.licenseUrl}>{leagueCredit.license}</a></small>}
      </div>
      <div>
        <h3>{pt ? "Seleção" : "National team"}</h3>
        {teams.length === 0 && <><strong>—</strong>{fields()}<div className="gameTeamCompetition"><span>{pt ? "Confederação" : "Confederation"}</span><span>—</span></div></>}
        {teams.map(team => {
          const assignment = gameTeamAssignment(game, "national", team.eaTeamId)
          const code = getCountryFlag(team.name)?.code
          const federation = code ? confederations[code] : undefined
          const name = pt ? confederationNames[federation as keyof typeof confederationNames] :
            federation === "CAF" ? "Confederation of African Football" : federation === "UEFA" ? "Union of European Football Associations" : undefined
          const countryHref = nationalityHref(locale, team.name)
          const verifiedCode = team.name === 'Congo' ? nativeCongoFlag(player.nativeGameProfile?.eaId, player.dateOfBirth) : undefined
          const flag = <GameNationalIdentity locale={locale} name={team.name} eaTeamId={team.eaTeamId} verifiedCode={verifiedCode} />
          return <div key={team.eaTeamId}>
            {countryHref ? <Link className="gameTeamIdentity gameCountryLink" href={countryHref} prefetch={false}>{flag}</Link> : <div className="gameTeamIdentity">{flag}</div>}
            {fields(assignment?.position ? displayPosition(assignment.position, locale) : undefined,
              nativeTeams ? nativeTeams.find(row => row.eaTeamId === team.eaTeamId)?.shirt ?? undefined : assignment?.shirt ?? nativeNationalShirt1199(player.nativeGameProfile, team.eaTeamId, game))}
            <div className="gameTeamCompetition"><span>{pt ? "Confederação" : "Confederation"}</span><strong>{federation ?? "—"}{name && <small> · {name}</small>}</strong></div>
          </div>
        })}
        {!nativeTeams && teams.some(t => nativeNationalShirt1199(player.nativeGameProfile, t.eaTeamId, game) !== undefined) && <small className="nativeProfileSource">FC27 · {pt ? 'elenco 1199 · camisa da seleção, não do clube' : 'roster 1199 · national-team shirt, not club shirt'}</small>}
      </div>
    </div>
  </section>
}
