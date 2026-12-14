import type { Locale } from "../../lib/i18n"
import type { FixtureRow, StandingGroup } from "../../lib/clubCompetitionSnapshot"
import styles from "./ClubRealCompetition.module.css"

const copy = {
  pt: { season: "Temporada da fonte", updated: "Atualizado", unavailable: "Dados da temporada ainda não disponíveis.",
    club: "Clube", played: "J", wins: "V", draws: "E", losses: "D", goals: "Gols", diff: "Saldo", points: "Pts",
    date: "Data", match: "Partida", score: "Placar", status: "Status" },
  en: { season: "Source season", updated: "Updated", unavailable: "Season data is not available yet.",
    club: "Club", played: "P", wins: "W", draws: "D", losses: "L", goals: "Goals", diff: "GD", points: "Pts",
    date: "Date", match: "Match", score: "Score", status: "Status" },
}

export function ClubStandings({ locale, data, teamId }: { locale: Locale; data: { season: number; fetchedAt: Date; groups: StandingGroup[] } | null; teamId: number | null }) {
  const c = copy[locale]
  if (!data) return <p className="playersEmpty">{c.unavailable}</p>
  return <div data-domain="real"><p>{c.season}: {data.season} · {c.updated}: {data.fetchedAt.toLocaleDateString(locale === "pt" ? "pt-BR" : "en-US", { timeZone: "UTC" })}</p>
    {data.groups.map((group, index) => <div className={styles.scroll} key={index}><table className={styles.table}><thead><tr>
      <th scope="col">#</th><th scope="col">{c.club}</th><th scope="col">{c.played}</th><th scope="col">{c.wins}</th><th scope="col">{c.draws}</th><th scope="col">{c.losses}</th><th scope="col">{c.goals}</th><th scope="col">{c.diff}</th><th scope="col">{c.points}</th>
    </tr></thead><tbody>{group.rows.map(row => <tr key={row.teamId} className={row.teamId === teamId ? styles.current : ""}>
      <td>{row.rank}</td><th scope="row">{row.team}</th><td>{row.played}</td><td>{row.wins}</td><td>{row.draws}</td><td>{row.losses}</td><td>{row.goalsFor}:{row.goalsAgainst}</td><td>{row.goalDifference}</td><td>{row.points}</td>
    </tr>)}</tbody></table></div>)}
  </div>
}

export function ClubFixtures({ locale, data }: { locale: Locale; data: { season: number; fetchedAt: Date; fixtures: FixtureRow[] } | null }) {
  const c = copy[locale]
  if (!data) return <p className="playersEmpty">{c.unavailable}</p>
  return <div data-domain="real"><p>{c.season}: {data.season} · {c.updated}: {data.fetchedAt.toLocaleDateString(locale === "pt" ? "pt-BR" : "en-US", { timeZone: "UTC" })}</p>
    <div className={styles.scroll}><table className={styles.table}><thead><tr><th scope="col">{c.date}</th><th scope="col">{c.match}</th><th scope="col">{c.score}</th><th scope="col">{c.status}</th></tr></thead>
      <tbody>{data.fixtures.map(row => <tr key={row.id}><td>{new Date(row.date).toLocaleString(locale === "pt" ? "pt-BR" : "en-US", { timeZone: "UTC", dateStyle: "short", timeStyle: "short" })} UTC</td>
        <th scope="row">{row.home} × {row.away}</th><td>{row.homeGoals === null || row.awayGoals === null ? "—" : `${row.homeGoals}–${row.awayGoals}`}</td><td>{row.status}</td></tr>)}</tbody></table></div>
  </div>
}
