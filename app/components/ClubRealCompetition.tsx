import type { Locale } from "../../lib/i18n"
import type { FixtureRow, StandingGroup } from "../../lib/clubCompetitionSnapshot"
import { realSeasonLabel } from "../../lib/realCompetitionSeason"
import styles from "./ClubRealCompetition.module.css"

const copy = {
  pt: { season: "Temporada", updated: "Observado em", unavailable: "Dados atuais desta competição ainda não disponíveis.",
    club: "Clube", played: "J", wins: "V", draws: "E", losses: "D", goals: "Gols", diff: "Saldo", points: "Pts",
    date: "Data", match: "Partida", score: "Placar", status: "Status", group: "Grupo / fase", empty: "Nenhuma partida informada para esta competição e temporada.", real: "Dados do futebol real" },
  en: { season: "Season", updated: "Observed on", unavailable: "Current data for this competition is not available yet.",
    club: "Club", played: "P", wins: "W", draws: "D", losses: "L", goals: "Goals", diff: "GD", points: "Pts",
    date: "Date", match: "Match", score: "Score", status: "Status", group: "Group / stage", empty: "No fixtures reported for this competition and season.", real: "Real football data" },
}
const statuses: Record<string, [string, string]> = {
  TBD: ["A confirmar", "To be defined"], NS: ["Agendada", "Scheduled"], "1H": ["1º tempo", "First half"], HT: ["Intervalo", "Half-time"], "2H": ["2º tempo", "Second half"],
  ET: ["Prorrogação", "Extra time"], BT: ["Intervalo da prorrogação", "Extra-time break"], P: ["Pênaltis", "Penalties"], SUSP: ["Suspensa", "Suspended"], INT: ["Interrompida", "Interrupted"],
  FT: ["Encerrada", "Finished"], AET: ["Encerrada após prorrogação", "Finished after extra time"], PEN: ["Encerrada nos pênaltis", "Finished on penalties"],
  PST: ["Adiada", "Postponed"], CANC: ["Cancelada", "Cancelled"], ABD: ["Abandonada", "Abandoned"], AWD: ["Resultado administrativo", "Awarded"], WO: ["W.O.", "Walkover"], LIVE: ["Ao vivo", "Live"],
}
type Source = { season: number; providerLeagueId: number; fetchedAt: Date }
function SourceLine({ locale, data }: { locale: Locale; data: Source }) {
  const c = copy[locale]
  return <p className={styles.source}>{c.real} · {c.season}: {realSeasonLabel(data.season, data.providerLeagueId)} · {c.updated}: {data.fetchedAt.toLocaleDateString(locale === "pt" ? "pt-BR" : "en-US", { timeZone: "UTC" })}</p>
}
export function ClubStandings({ locale, data, teamId }: { locale: Locale; data: (Source & { groups: StandingGroup[] }) | null; teamId: number | null }) {
  const c = copy[locale]
  if (!data) return <p className="playersEmpty">{c.unavailable}</p>
  return <div className={styles.root} data-domain="real"><SourceLine locale={locale} data={data} />
    {data.groups.map((group, index) => <div className={styles.scroll} key={index} tabIndex={0} role="region" aria-label={`${c.group} ${group.label ?? index + 1}`}><table className={styles.table}>
      {(group.label || data.groups.length > 1) && <caption>{group.label ?? `${c.group} ${index + 1}`}</caption>}<thead><tr>
      <th scope="col">#</th><th scope="col">{c.club}</th><th scope="col">{c.played}</th><th scope="col">{c.wins}</th><th scope="col">{c.draws}</th><th scope="col">{c.losses}</th><th scope="col">{c.goals}</th><th scope="col">{c.diff}</th><th scope="col">{c.points}</th>
    </tr></thead><tbody>{group.rows.map(row => <tr key={row.teamId} className={row.teamId === teamId ? styles.current : ""}>
      <td>{row.rank}</td><th scope="row">{row.team}</th><td>{row.played}</td><td>{row.wins}</td><td>{row.draws}</td><td>{row.losses}</td><td>{row.goalsFor}:{row.goalsAgainst}</td><td>{row.goalDifference}</td><td>{row.points}</td>
    </tr>)}</tbody></table></div>)}
  </div>
}
export function ClubFixtures({ locale, data }: { locale: Locale; data: (Source & { fixtures: FixtureRow[] }) | null }) {
  const c = copy[locale]
  if (!data) return <p className="playersEmpty">{c.unavailable}</p>
  return <div className={styles.root} data-domain="real"><SourceLine locale={locale} data={data} />
    {!data.fixtures.length ? <p className="playersEmpty">{c.empty}</p> : <div className={styles.scroll} tabIndex={0} role="region" aria-label={c.match}><table className={styles.table}><thead><tr><th scope="col">{c.date}</th><th scope="col">{c.match}</th><th scope="col">{c.score}</th><th scope="col">{c.status}</th></tr></thead>
      <tbody>{data.fixtures.map(row => <tr key={row.id}><td><time dateTime={row.date}>{new Date(row.date).toLocaleString(locale === "pt" ? "pt-BR" : "en-US", { timeZone: "UTC", dateStyle: "short", timeStyle: "short" })} UTC</time></td>
        <th scope="row">{row.home} × {row.away}</th><td>{["PST", "CANC", "ABD", "TBD", "NS"].includes(row.status) || row.homeGoals === null || row.awayGoals === null ? "—" : `${row.homeGoals}–${row.awayGoals}`}</td><td>{statuses[row.status]?.[locale === "pt" ? 0 : 1] ?? "—"}</td></tr>)}</tbody></table></div>}
  </div>
}
