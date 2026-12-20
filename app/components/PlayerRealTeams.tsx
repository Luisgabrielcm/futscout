import type { Locale } from "../../lib/i18n"
import { localizedHref } from "../../lib/i18n"
import type { BoundClub } from "../../lib/jointTransferContexts"
import type { PlayerRealLifeProfile } from "../../types/playerRealLife"
import { getCountryFlag } from "../../lib/countryFlags"
import ClubLogo from "./ClubLogo"
import LeagueLogo from "./LeagueLogo"
import { readReviewedRealClub } from "../../services/realEconomicGapReferences.server"
import { PlayerNationalContext, TeamCompetition, TeamFields, TeamIdentity, TeamProvenance } from "./PlayerTeamDetails"
import { observedRealNationalTeams, realNationalWorldCup, realTeamPosition } from "../../lib/playerTeamEvidence"
import { selectedClubShirt } from "../../lib/nativeFc27Profile"
export default function PlayerRealTeams({ locale, player, provenance = false }: { locale: Locale; player: PlayerRealLifeProfile; provenance?: boolean }) {
  const en = locale === "en"
  const real = player.transferContexts?.real
  const legacy = player.clubContexts?.real
  // Never fall back to a Game membership, or to a stale approved club when a
  // newer Real membership explicitly has no club.
  const state = real ? real.clubState : player.clubContexts ? legacy?.status ?? "UNKNOWN" : player.approvedCurrentClub ? "CLUB" : "UNKNOWN"
  const current = real ? real.playingClub : player.clubContexts ? legacy?.club : player.approvedCurrentClub
  const approved = player.approvedCurrentClub
  const club = state === "CLUB" ? current : null
  const documentary = state === "UNKNOWN" || state === "CLUB" ? readReviewedRealClub(player) : null
  const confirmed = state === "UNKNOWN" ? documentary : null
  const documentedLoan = documentary?.loan && (!club || club.name === documentary.club) ? documentary.loan : null
  const identified = club && approved && (("id" in club && club.id === approved.id) ||
    ("eaId" in club && club.eaId != null && club.eaId === approved.eaId)) ? approved : null
  const bound = real?.playingClub as BoundClub | null | undefined
  const slug = identified?.slug ?? (state === "CLUB" ? bound?.slug : null)
  const registry = club && "id" in club && player.realTeamAssets?.clubId === club.id ? player.realTeamAssets : null
  const league = identified?.league ?? registry?.leagueContext ?? (state === "CLUB" ? bound?.league : null)
  const clubAsset = registry && registry.club?.entityId === registry?.clubId ? registry?.club : identified?.asset
  const leagueAsset = registry && league && "id" in league && registry?.leagueId === league.id && registry?.league?.entityId === league.id
    ? registry.league : identified?.league.asset
  const loanStatus = real?.loanStatus ? (en ? {
    PENDING_VERIFICATION: "Under review", RETURN_CONFIRMED: "Return confirmed", PERMANENT_CONFIRMED: "Permanent transfer confirmed", ENDED_CONFIRMED: "Loan ended", ACTIVE: "Active loan", ACTIVE_IN_SNAPSHOT: "Active loan", UNKNOWN: "Unconfirmed",
  } : {
    PENDING_VERIFICATION: "Em análise", RETURN_CONFIRMED: "Retorno confirmado", PERMANENT_CONFIRMED: "Transferência definitiva confirmada", ENDED_CONFIRMED: "Empréstimo encerrado", ACTIVE: "Empréstimo ativo", ACTIVE_IN_SNAPSHOT: "Empréstimo ativo", UNKNOWN: "Não confirmado",
  })[real.loanStatus] : null
  const labels: Record<string, string> = en ? {
    FREE_AGENT: "Player without a club", RETIRED: "Retired", DECEASED: "Deceased",
    PROFESSIONAL_CAREER_INACTIVE: "Outside professional football", UNKNOWN: "Club not confirmed",
  } : {
    FREE_AGENT: "Jogador sem clube", RETIRED: "Aposentado", DECEASED: "Falecido",
    PROFESSIONAL_CAREER_INACTIVE: "Fora do futebol profissional", UNKNOWN: "Clube não confirmado",
  }
  const matchShirt = club && "id" in club && player.realClubMatchShirt?.clubId === club.id ? player.realClubMatchShirt : undefined
  const matchPosition = club && "id" in club && player.realClubMatchPosition?.clubId === club.id ? player.realClubMatchPosition : undefined
  const clubEaId = club && "eaId" in club ? club.eaId : identified?.eaId
  const reference = player.gameTeamReference
  const gameShirt = selectedClubShirt(reference?.club, clubEaId)
  const gamePosition = clubEaId && reference?.club?.eaId === clubEaId ? reference.position : undefined
  const gameSource = reference && (en ? "FC27 roster " : "Elenco FC27 ") + reference.version
  const day = (value: string) => new Intl.DateTimeFormat(en ? "en-GB" : "pt-BR", { timeZone: "UTC" }).format(new Date(value))
  const loan = real?.loanParties
  const dates = real?.loanDates
  const purchase = real?.purchase
  const purchaseLabel = purchase?.kind === "OPTION" ? en ? "Purchase option" : "Opção de compra"
    : purchase?.kind === "OBLIGATION" ? en ? "Purchase obligation" : "Obrigação de compra"
    : purchase?.kind === "CONDITIONAL_OBLIGATION" ? en ? "Conditional purchase obligation" : "Obrigação de compra condicional" : purchase?.kind === "NONE_CONFIRMED" ? en ? "No purchase terms" : "Sem cláusula de compra" : null
  const matches = (date: string) => (en ? "Confirmed match · " : "Jogo confirmado · ") + day(date)
  const position = matchPosition ? { value: realTeamPosition(matchPosition.position, locale), source: matches(matchPosition.date) }
    : gamePosition ? { value: realTeamPosition(gamePosition, locale), source: gameSource } : undefined
  const appearances = observedRealNationalTeams(player.statistics)
  const cup = realNationalWorldCup(player)
  const national = cup && (appearances[0]?.season ?? 0) <= 2026 ? [{
    id: "wc26", name: cup.country, evidenceUrl: cup.source,
    evidence: en ? "2026 World Cup squad · OpenFootball" : "Convocação da Copa de 2026 · OpenFootball",
    shirt: { value: cup.shirt }, position: { value: realTeamPosition(cup.position, locale) },
  }] : appearances.map(row => {
    const countryCode = getCountryFlag(row.teamName)?.code
    const references = reference?.nationalTeams.filter(team => countryCode && getCountryFlag(team.name)?.code === countryCode) ?? []
    const number = references.length === 1 ? references[0].shirt : null
    return {
      id: String(row.apiTeamId), name: row.teamName,
      evidence: `${row.competitionName} · ${row.season}`,
      shirt: typeof number === "number" && Number.isInteger(number) && number >= 1 && number <= 99
        ? { value: number, source: gameSource } : undefined,
      position: row.position ? { value: realTeamPosition(row.position, locale) } : position ?? (reference?.position
        ? { value: realTeamPosition(reference.position, locale), source: gameSource } : undefined),
    }
  })

  const clubName = club?.name ?? confirmed?.club ?? labels[state] ?? labels.UNKNOWN
  const shirt = matchShirt ? { value: matchShirt.number, source: matches(matchShirt.date) } : gameShirt === undefined
    ? undefined : { value: gameShirt, source: gameSource }

  if (provenance) return <TeamProvenance locale={locale} club={clubName} shirt={shirt} position={position}
    clubSource={documentary?.source} teams={national} />

  return <section className="profileSection realTeams" aria-labelledby="real-teams-title" data-domain="real">
    <h2 id="real-teams-title">{en ? 'Where they play' : 'Onde joga'}</h2>
    <div className="playerTeamGrid"><div>
    <section aria-label={en ? "Real-world club" : "Clube na vida real"}>
      <h3>{en ? "Club" : "Clube"}</h3>
      <TeamIdentity href={slug && club ? localizedHref(locale, `/clubes/${encodeURIComponent(slug)}`) : undefined}>
        {(club || confirmed) && <ClubLogo locale={locale} name={club?.name ?? confirmed?.club ?? labels.UNKNOWN}
          asset={clubAsset} src={!clubAsset ? identified?.imageUrl : undefined} size="medium" />}
        <strong>{clubName}</strong>
      </TeamIdentity>
      {confirmed?.provisional && <span className="careerEconomicSource">{en ? "Provisional registration under court ruling" : "Vínculo provisório por decisão judicial"}</span>}
      <TeamFields locale={locale} position={position} shirt={shirt} />
      <TeamCompetition label={en ? "League" : "Liga"}>{league && <TeamIdentity href={league.slug ? localizedHref(locale, `/ligas/${encodeURIComponent(league.slug)}`) : undefined}>
        <LeagueLogo locale={locale} name={league.name} asset={leagueAsset} size="small" />{league.name}
      </TeamIdentity>}</TeamCompetition>
    </section>
</div><PlayerNationalContext locale={locale} nationality={player.nationality} teams={national} /></div>
    {real && (loan || real.loanStatus === "UNKNOWN" || real.activity) && <div className="realHeaderLoan">
      {real.loanBadge && real.parentClub && <span>{en ? "On loan from" : "Emprestado pelo"} {real.parentClub.name}</span>}
      {loan && !real.loanBadge && <span>{en ? "Loan status" : "Situação do empréstimo"}: {loanStatus}</span>}
      {loan && !real.loanBadge && <span>{en ? "Parent club" : "Clube de origem"}: {loan.parentClub.name}</span>}
      {dates?.startsAt && <span>{en ? "From" : "Início"}: {day(dates.startsAt)}</span>}
      {dates?.endsAt ? <span>{en ? "Until" : "Até"}: {day(dates.endsAt)}</span> : dates?.endSeason && <span>{en ? "Season" : "Temporada"}: {dates.endSeason}</span>}
      {purchaseLabel && <span>{purchaseLabel}{purchase?.condition ? `: ${purchase.condition}` : ""}{purchase?.kind === "OBLIGATION" && !purchase.condition ? en ? " — trigger conditions unconfirmed" : " — condições de acionamento não confirmadas" : ""}</span>}
      {real.loanStatus === "UNKNOWN" && <span>{en ? "Registration type unconfirmed" : "Modalidade do vínculo não confirmada"}</span>}
      {real.activity && <span>{en ? "Retired from professional football; active at amateur level" : "Aposentado profissionalmente; atuação amadora"}</span>}
    </div>}
    {documentedLoan && !dates?.endsAt && !dates?.endSeason && <div className="realHeaderLoan">
      <span>{en ? "Loan from" : "Emprestado por"} {documentedLoan.lender}</span>
      <span>{en ? "Announced loan end" : "Término anunciado do empréstimo"} {day(documentedLoan.endsAt)}</span>
    </div>}
  </section>
}
