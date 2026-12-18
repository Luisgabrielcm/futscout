import Link from "next/link"
import type { Locale } from "../../lib/i18n"
import { localizedHref } from "../../lib/i18n"
import type { BoundClub } from "../../lib/jointTransferContexts"
import type { PlayerRealLifeProfile } from "../../types/playerRealLife"
import { getCountryFlag } from "../../lib/countryFlags"
import ClubLogo from "./ClubLogo"
import CountryFlag from "./CountryFlag"
import LeagueLogo from "./LeagueLogo"
import { readReviewedRealClub } from "../../services/realEconomicGapReferences.server"
export default function PlayerRealTeams({locale,player}:{locale:Locale;player:PlayerRealLifeProfile}) {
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
  const identified = club && approved && ("id" in club && club.id === approved.id) ? approved : null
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
  const day = (value: string) => new Intl.DateTimeFormat(en ? "en-GB" : "pt-BR", { timeZone: "UTC" }).format(new Date(value))
  const loan = real?.loanParties
  const dates = real?.loanDates
  const purchase = real?.purchase
  const purchaseLabel = purchase?.kind === "OPTION" ? en ? "Purchase option" : "Opção de compra"
    : purchase?.kind === "OBLIGATION" ? en ? "Purchase obligation" : "Obrigação de compra"
    : purchase?.kind === "CONDITIONAL_OBLIGATION" ? en ? "Conditional purchase obligation" : "Obrigação de compra condicional" : purchase?.kind === "NONE_CONFIRMED" ? en ? "No purchase terms" : "Sem cláusula de compra" : null
  const code = getCountryFlag(player.nationality)?.code
  // Association affiliation, never evidence of national-team membership.
  const federations: Record<string,string> = {FR:'UEFA',ES:'UEFA',NO:'UEFA',PT:'UEFA',DE:'UEFA',IT:'UEFA',NL:'UEFA',BE:'UEFA',HR:'UEFA',DK:'UEFA',SE:'UEFA',CH:'UEFA',AT:'UEFA',PL:'UEFA','GB-ENG':'UEFA','GB-SCT':'UEFA','GB-WLS':'UEFA','GB-NIR':'UEFA',IE:'UEFA',EG:'CAF',MA:'CAF',SN:'CAF',DZ:'CAF',TN:'CAF',NG:'CAF',CM:'CAF',CI:'CAF',GH:'CAF',ZA:'CAF',BR:'CONMEBOL',AR:'CONMEBOL',UY:'CONMEBOL',CO:'CONMEBOL',CL:'CONMEBOL',EC:'CONMEBOL',US:'Concacaf',MX:'Concacaf',CA:'Concacaf',JP:'AFC',KR:'AFC',AU:'AFC',SA:'AFC',NZ:'OFC'}
  return <section className="profileSection realTeams" aria-labelledby="real-teams-title" data-domain="real">
    <h2 id="real-teams-title">{en ? 'Where they play' : 'Onde joga'}</h2>
    <div className="realTeamGrid"><div>
    <section className="realHeaderClub" aria-label={en ? "Real-world club" : "Clube na vida real"}>
      <h3>{en ? "Club" : "Clube"}</h3>
      <div className="realHeaderClubIdentity">
        <ClubLogo locale={locale} name={club?.name ?? confirmed?.club ?? labels[state] ?? labels.UNKNOWN} asset={clubAsset} size="medium" />
        {slug && club ? <Link href={localizedHref(locale, `/clubes/${encodeURIComponent(slug)}`)}>{club.name}</Link>
          : <strong>{club?.name ?? confirmed?.club ?? labels[state] ?? labels.UNKNOWN}</strong>}
      </div>
      {confirmed && <a className="careerEconomicSource" href={confirmed.source}>{en ? "Club source" : "Fonte do vínculo"}</a>}
      {confirmed?.provisional && <span className="careerEconomicSource">{en ? "Provisional registration under court ruling" : "Vínculo provisório por decisão judicial"}</span>}
      {/* No verified shirt assignment is supplied by the Real reader. Game 1199 is not a Real fallback. */}
      <dl className="gameTeamFields realShirtFields"><div><dt>{en ? 'Shirt' : 'Camisa'}</dt><dd>—</dd></div></dl>
      <p className="realLeagueLabel">{en ? "League" : "Liga"}</p>
      {league?.slug ? <Link className="realHeaderLeague" href={localizedHref(locale, `/ligas/${encodeURIComponent(league.slug)}`)}>
        <LeagueLogo locale={locale} name={league.name} asset={leagueAsset} size="small" />{league.name}
      </Link> : league ? <span className="realHeaderLeague">
        <LeagueLogo locale={locale} name={league.name} asset={leagueAsset} size="small" />{league.name}
      </span> : <span>—</span>}
    </section>
</div><div className="realNationality">
    <h3>{en ? 'National team / nationality' : 'Seleção / nacionalidade'}</h3>
    <CountryFlag locale={locale} country={player.nationality} />
    <dl className="gameTeamFields realShirtFields"><div><dt>{en ? 'Shirt' : 'Camisa'}</dt><dd>—</dd></div></dl>
    <p>{en ? 'Confederation' : 'Confederação'}: <strong>{code ? federations[code] ?? '—' : '—'}</strong></p>
    </div></div>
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
      <a href={documentary?.source}>{en ? "Source" : "Fonte"}</a>
    </div>}
  </section>
}
