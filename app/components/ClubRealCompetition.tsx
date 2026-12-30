import type { Locale } from "../../lib/i18n"
import type { FixtureRow, StandingGroup } from "../../lib/clubCompetitionSnapshot"
import { realSeasonLabel } from "../../lib/realCompetitionSeason"
import { standingZone, standingZoneStage, type StandingZone } from "../../lib/clubStandingZones"
import type { AssetReference } from "../../lib/assetPipeline"
import ClubBadge from "./ClubBadge"
import { CompetitionName } from "./CompetitionIdentity"
import styles from "./ClubRealCompetition.module.css"

const copy = {
  pt: { season: "Temporada", updated: "Última atualização", unavailable: "Dados atuais desta competição ainda não disponíveis.",
    club: "Clube", played: "J", wins: "V", draws: "E", losses: "D", goals: "Gols", diff: "Saldo", points: "Pts",
    round: "Rodada", venue: "Mando", home: "Casa", away: "Fora", date: "Data", match: "Adversário", score: "Placar", status: "Status", group: "Grupo / fase", empty: "Nenhuma partida informada para esta competição e temporada.", real: "Dados do futebol real" },
  en: { season: "Season", updated: "Last updated", unavailable: "Current data for this competition is not available yet.",
    club: "Club", played: "P", wins: "W", draws: "D", losses: "L", goals: "Goals", diff: "GD", points: "Pts",
    round: "Matchday", venue: "Venue", home: "Home", away: "Away", date: "Date", match: "Opponent", score: "Score", status: "Status", group: "Group / stage", empty: "No fixtures reported for this competition and season.", real: "Real football data" },
}
const statuses: Record<string, [string, string]> = {
  TBD: ["A confirmar", "To be defined"], NS: ["Agendada", "Scheduled"], "1H": ["1º tempo", "First half"], HT: ["Intervalo", "Half-time"], "2H": ["2º tempo", "Second half"],
  ET: ["Prorrogação", "Extra time"], BT: ["Intervalo da prorrogação", "Extra-time break"], P: ["Pênaltis", "Penalties"], SUSP: ["Suspensa", "Suspended"], INT: ["Interrompida", "Interrupted"],
  FT: ["Encerrada", "Finished"], AET: ["Encerrada após prorrogação", "Finished after extra time"], PEN: ["Encerrada nos pênaltis", "Finished on penalties"],
  PST: ["Adiada", "Postponed"], CANC: ["Cancelada", "Cancelled"], ABD: ["Abandonada", "Abandoned"], AWD: ["Resultado administrativo", "Awarded"], WO: ["W.O.", "Walkover"], LIVE: ["Ao vivo", "Live"],
}
type Source = { season: number; providerLeagueId: number; fetchedAt: Date; edition?: string }
function SourceLine({ locale, data }: { locale: Locale; data: Source }) {
  const c = copy[locale]
  return <p className={styles.source}>{c.real} · {c.season}: {data.edition ?? realSeasonLabel(data.season, data.providerLeagueId)} · {c.updated}: {data.fetchedAt.toLocaleString(locale === "pt" ? "pt-BR" : "en-US", {timeZone:"UTC",dateStyle:"short",timeStyle:"short"})} UTC</p>
}
const zoneNames: Record<StandingZone, [string, string]> = {
  champions: ["Zona da Champions League", "Champions League zone"],
  europa: ["Zona da Europa League", "Europa League zone"],
  conference: ["Zona da Conference League", "Conference League zone"],
  relegation: ["Zona de rebaixamento", "Relegation zone"],
  promotion: ["Acesso direto", "Direct promotion"],
  "promotion-playoff": ["Playoffs de acesso", "Promotion playoffs"],
  "relegation-playoff": ["Playoffs de rebaixamento", "Relegation playoffs"],
  libertadores: ["Libertadores", "Libertadores"],
  sudamericana: ["Sul-Americana", "Sudamericana"],
  continental: ["Classificação continental", "Continental qualification"],
}
function zoneLabel(locale: Locale, zone: StandingZone) { return zoneNames[zone][locale === "pt" ? 0 : 1] }
function ZoneLegend({ locale, group }: { locale: Locale; group: StandingGroup }) {
  const zones = [...new Map(group.rows.flatMap(row => { const zone = standingZone(row.description), stage = standingZoneStage(row.description, locale); return zone ? [[`${zone}:${stage ?? ''}`, { zone, stage }] as const] : [] })).values()]
  return zones.length ? <ul className={styles.zoneLegend} aria-label={locale === "pt" ? "Zonas da classificação informadas pela fonte" : "Standings zones reported by the source"}>
    {zones.map(({zone,stage}) => <li key={`${zone}:${stage}`} data-zone={zone}><span aria-hidden="true" />{zoneLabel(locale, zone)}{stage ? ` · ${stage}` : ''}</li>)}
  </ul> : null
}
export function ClubStandings({ locale, data, teamId, crestByTeamId, competitionName }: { locale: Locale; data: (Source & { groups: StandingGroup[] }) | null; teamId: number | null; crestByTeamId?: Record<number, AssetReference>; competitionName?: string }) {
  const c = copy[locale]
  if (!data) return <p className="playersEmpty">{c.unavailable}</p>
  return <div className={styles.root} data-domain="real">
    {data.groups.map((group, index) => <div key={index}>
      <ZoneLegend locale={locale} group={group} />
      <div className={styles.scroll} tabIndex={0} role="region" aria-label={`${c.group} ${group.label ?? index + 1}`}><table className={styles.table}>
      {(group.label || data.groups.length > 1) && <caption>{group.label && group.label === competitionName ? <CompetitionName>{group.label}</CompetitionName> : group.label ?? `${c.group} ${index + 1}`}</caption>}<thead><tr>
      <th scope="col">#</th><th scope="col">{c.club}</th><th scope="col">{c.points}</th><th scope="col">{c.played}</th><th scope="col">{c.wins}</th><th scope="col">{c.draws}</th><th scope="col">{c.losses}</th><th scope="col">{c.goals}</th><th scope="col">{c.diff}</th>
    </tr></thead><tbody>{group.rows.map(row => { const zone = standingZone(row.description); return <tr key={row.teamId} className={row.teamId === teamId ? styles.current : ""} data-zone={zone ?? undefined}>
      <td className={styles.rank} title={row.description} aria-label={zone ? `${row.rank} · ${zoneLabel(locale, zone)}${standingZoneStage(row.description,locale) ? ' · '+standingZoneStage(row.description,locale) : ''}` : undefined}>{row.rank}</td><th scope="row"><span className={styles.team}><span className={styles.crestSlot}><ClubBadge locale={locale} name={row.team} asset={crestByTeamId?.[row.teamId]} size="small" /></span><span>{row.team}</span></span></th><td>{row.points}</td><td>{row.played}</td><td>{row.wins}</td><td>{row.draws}</td><td>{row.losses}</td><td>{row.goalsFor}:{row.goalsAgainst}</td><td>{row.goalDifference}</td>
    </tr> })}</tbody></table></div></div>)}
  </div>
}
export function ClubFixtures({ locale, data }: { locale: Locale; data: (Source & { fixtures: FixtureRow[] }) | null }) {
  const c = copy[locale]
  if (!data) return <p className="playersEmpty">{c.unavailable}</p>
  return <div className={styles.root} data-domain="real"><SourceLine locale={locale} data={data} />
    {!data.fixtures.length ? <p className="playersEmpty">{c.empty}</p> : <div className={styles.scroll} tabIndex={0} role="region" aria-label={c.match}><table className={styles.table}><thead><tr><th scope="col">{c.round}</th><th scope="col">{c.date}</th><th scope="col">{c.match}</th><th scope="col">{c.venue}</th><th scope="col">{c.score}</th><th scope="col">{c.status}</th></tr></thead>
      <tbody>{data.fixtures.map(row => <tr key={row.id}><td>{row.round?.match(/^Regular Season - (\d+)$/)?.[1] ?? row.round ?? "—"}</td><td><time dateTime={row.date}>{new Date(row.date).toLocaleString(locale === "pt" ? "pt-BR" : "en-US", { timeZone: "UTC", dateStyle: "short", timeStyle: "short" })} UTC</time></td>
        <th scope="row">{row.opponent}</th><td>{row.isHome ? c.home : c.away}</td><td>{["PST", "CANC", "ABD", "TBD", "NS"].includes(row.status) || row.homeGoals === null || row.awayGoals === null ? "—" : row.isHome ? `${row.homeGoals}–${row.awayGoals}` : `${row.awayGoals}–${row.homeGoals}`}</td><td>{statuses[row.status]?.[locale === "pt" ? 0 : 1] ?? "—"}</td></tr>)}</tbody></table></div>}
  </div>
}
