import type { ReactNode } from "react"
import { RealEconomicSummary } from "./PlayerRealMarketValue"
import Link from "next/link"
import { localizedHref, type Locale } from "../../lib/i18n"
import type { BoundClub } from "../../lib/jointTransferContexts"
import type { PlayerRealLifeProfile } from "../../types/playerRealLife"
import ClubLogo from "./ClubLogo"
import CountryFlag from "./CountryFlag"
import LeagueLogo from "./LeagueLogo"
import PlayerImage from "./PlayerImage"

export default function PlayerRealLifeHeader({ locale, player, economics }: {
  locale: Locale
  player: PlayerRealLifeProfile
  economics?: ReactNode
}) {
  const en = locale === "en"
  const real = player.transferContexts?.real
  const legacy = player.clubContexts?.real
  // Never fall back to a Game membership, or to a stale approved club when a
  // newer Real membership explicitly has no club.
  const state = real ? real.clubState : player.clubContexts ? legacy?.status ?? "UNKNOWN" : player.approvedCurrentClub ? "CLUB" : "UNKNOWN"
  const current = real ? real.playingClub : player.clubContexts ? legacy?.club : player.approvedCurrentClub
  const approved = player.approvedCurrentClub
  const club = state === "CLUB" ? current : null
  const identified = club && approved && ("id" in club && club.id === approved.id) ? approved : null
  const bound = real?.playingClub as BoundClub | null | undefined
  const slug = identified?.slug ?? (state === "CLUB" ? bound?.slug : null)
  const league = identified?.league ?? (state === "CLUB" ? bound?.league : null)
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
  const day = (value: string) => new Intl.DateTimeFormat(en ? "en-GB" : "pt-BR", { timeZone: "UTC" }).format(new Date(value))
  const loan = real?.loanParties
  const dates = real?.loanDates
  const purchase = real?.purchase
  const purchaseLabel = purchase?.kind === "OPTION" ? en ? "Purchase option" : "Opção de compra"
    : purchase?.kind === "OBLIGATION" ? en ? "Purchase obligation" : "Obrigação de compra"
    : purchase?.kind === "CONDITIONAL_OBLIGATION" ? en ? "Conditional purchase obligation" : "Obrigação de compra condicional" : purchase?.kind === "NONE_CONFIRMED" ? en ? "No purchase terms" : "Sem cláusula de compra" : null
  return <header className="playerHeader gameProfileHeader playerRealLifeHeader" data-domain="real">
    <div className="realHeaderIdentityColumn">
    <div className="playerHeaderIdentity">
      <div className="playerHeaderPhoto"><PlayerImage locale={locale} src={player.imageUrl ?? undefined} alt={player.name} /></div>
      <div className="playerHeaderInfo"><h1>{player.name}</h1><CountryFlag locale={locale} country={player.nationality} /></div>
    </div>
    <section className="realHeaderClub" aria-label={en ? "Real-world club" : "Clube na vida real"}>
      <div className="realHeaderClubIdentity">
        <ClubLogo locale={locale} name={club?.name ?? labels[state] ?? labels.UNKNOWN} asset={identified?.asset} size="medium" />
        {slug && club ? <Link href={localizedHref(locale, `/clubes/${encodeURIComponent(slug)}`)}>{club.name}</Link>
          : <strong>{club?.name ?? labels[state] ?? labels.UNKNOWN}</strong>}
      </div>
      {league?.slug && <Link className="realHeaderLeague" href={localizedHref(locale, `/ligas/${encodeURIComponent(league.slug)}`)}>
        <LeagueLogo locale={locale} name={league.name} asset={identified?.league.asset} size="small" />{league.name}
      </Link>}
    </section>
    </div>
    {economics ?? <RealEconomicSummary locale={locale} value={player.realMarketValue} />}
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
  </header>
}
