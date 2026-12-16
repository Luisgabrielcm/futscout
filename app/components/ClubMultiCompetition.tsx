import type { Locale } from '../../lib/i18n';
import { clubSchedule, competitionView } from '../../lib/clubMultiCompetition';
import type { VerifiedClubCompetition } from '../../lib/clubRealSeason';
import { ClubStandings } from './ClubRealCompetition';
import styles from './ClubRealCompetition.module.css';
const text = { pt: { choose: 'Competição', show: 'Mostrar', empty: 'Dados desta competição ainda não disponíveis.', edition: 'Edição', updated: 'Última atualização', all: 'Todas as competições confirmadas', phase: 'Fase / rodada', date: 'Data', opponent: 'Adversário', venue: 'Mando', score: 'Placar', status: 'Status', home: 'Casa', away: 'Fora', live: 'Jogo em andamento', next: 'Próximo confronto conhecido', last: 'Última fase registrada', sources: 'Atualização por competição' }, en: { choose: 'Competition', show: 'Show', empty: 'Data for this competition is not available yet.', edition: 'Edition', updated: 'Last updated', all: 'All confirmed competitions', phase: 'Stage / matchday', date: 'Date', opponent: 'Opponent', venue: 'Venue', score: 'Score', status: 'Status', home: 'Home', away: 'Away', live: 'Match in progress', next: 'Next known fixture', last: 'Last reported stage', sources: 'Updates by competition' } };
const statuses: Record<string, [
    string,
    string
]> = { FT: ['Encerrada', 'Finished'], AET: ['Encerrada após prorrogação', 'Finished after extra time'], PEN: ['Encerrada nos pênaltis', 'Finished on penalties'], NS: ['Agendada', 'Scheduled'], TBD: ['A confirmar', 'To be defined'], PST: ['Adiada', 'Postponed'], CANC: ['Cancelada', 'Cancelled'], ABD: ['Abandonada', 'Abandoned'], AWD: ['Resultado administrativo', 'Awarded'], WO: ['W.O.', 'Walkover'], '1H': ['1º tempo', 'First half'], HT: ['Intervalo', 'Half-time'], '2H': ['2º tempo', 'Second half'], ET: ['Prorrogação', 'Extra time'], BT: ['Intervalo da prorrogação', 'Extra-time break'], P: ['Pênaltis', 'Penalties'], SUSP: ['Suspensa', 'Suspended'], INT: ['Interrompida', 'Interrupted'], LIVE: ['Ao vivo', 'Live'] };
export function competitionRound(round: string | null, locale: Locale) { if (!round)
    return '—'; const league = round.match(/^(Regular Season|League Stage) - (\d+)$/); if (league)
    return `${league[1] === 'League Stage' ? (locale === 'pt' ? 'Fase de liga · ' : 'League phase · ') : ''}${locale === 'pt' ? 'Rodada' : 'Matchday'} ${league[2]}`; const known: Record<string, [
    string,
    string
]> = { 'Semi-finals': ['Semifinal', 'Semi-final'], 'Quarter-finals': ['Quartas de final', 'Quarter-final'], Final: ['Final', 'Final'], 'Round of 32': ['Dezesseisavos de final', 'Round of 32'], 'Round of 16': ['Oitavas de final', 'Round of 16'], '1st Round': ['Primeira fase', 'First round'], '2nd Round': ['Segunda fase', 'Second round'], 'Playoff round': ['Play-off', 'Play-off'] }; return known[round]?.[locale === 'pt' ? 0 : 1] ?? round; }
function stamp(date: Date, locale: Locale) { return date.toLocaleString(locale === 'pt' ? 'pt-BR' : 'en-US', { timeZone: 'UTC', dateStyle: 'short', timeStyle: 'short' }) + ' UTC'; }
export function ClubCompetitionSelector({ locale, competitions, path, selected }: {
    locale: Locale;
    competitions: VerifiedClubCompetition[];
    path: string;
    selected: string | undefined;
}) { if (!competitions.length)
    return null; const c = text[locale]; return <form className={styles.selector} action={path} method="get"><input type="hidden" name="tab" value="standings"/><label htmlFor="club-competition">{c.choose}</label><select id="club-competition" name="competition" defaultValue={selected ?? String(competitions[0].providerLeagueId)}>{selected && !competitions.some(x => String(x.providerLeagueId) === selected) && <option value={selected}>{c.empty}</option>}{competitions.map(x => <option key={x.providerLeagueId} value={x.providerLeagueId}>{x.name} · {x.edition}</option>)}</select><button type="submit">{c.show}</button></form>; }
export function ClubSelectedCompetition({ locale, competition, teamId }: {
    locale: Locale;
    competition: VerifiedClubCompetition | undefined;
    teamId: number;
}) { const c = text[locale]; if (!competition)
    return <p className="playersEmpty">{c.empty}</p>; const view = competitionView(competition, clubSchedule(teamId, [competition])); if (view.kind === 'STANDINGS')
    return <ClubStandings locale={locale} teamId={teamId} data={{ season: competition.season, edition: competition.edition, providerLeagueId: competition.providerLeagueId, fetchedAt: competition.standingsFetchedAt ?? competition.fetchedAt, groups: [...view.groups] }}/>; return <div data-domain="real" data-competition={competition.providerLeagueId} className={styles.root}><p className={styles.source}>{competition.name} · {c.edition}: {competition.edition} · {c.updated}: {stamp(competition.fetchedAt, locale)}</p>{view.kind === 'CUP_STAGE' ? <div className={styles.stage}><strong>{view.stage.kind === 'IN_PROGRESS' ? c.live : view.stage.kind === 'NEXT_REPORTED' ? c.next : c.last}</strong><p>{competitionRound(view.stage.label, locale)}</p></div> : <p className="playersEmpty">{c.empty}</p>}</div>; }
export function ClubAggregateCalendar({ locale, competitions, teamId }: {
    locale: Locale;
    competitions: VerifiedClubCompetition[];
    teamId: number;
}) { const c = text[locale]; if (!competitions.length)
    return <p className="playersEmpty">{c.empty}</p>; const matches = clubSchedule(teamId, competitions); return <div data-domain="real" data-calendar="multi" className={styles.root}><p className={styles.source}>{c.all} · {c.updated}: {stamp(new Date(Math.max(...competitions.map(x=>(x.fixturesFetchedAt??x.fetchedAt).getTime()))),locale)}</p><details className={styles.source}><summary>{c.sources}</summary><ul>{competitions.map(x => <li key={x.providerLeagueId}>{x.name} · {x.edition} · {c.updated}: {stamp(x.fixturesFetchedAt??x.fetchedAt, locale)}</li>)}</ul></details><div className={styles.scroll} role="region" aria-label={c.all} tabIndex={0}><table className={styles.table}><thead><tr>{[c.choose, c.phase, c.date, c.opponent, c.venue, c.score, c.status].map(t => <th key={t} scope="col">{t}</th>)}</tr></thead><tbody>{matches.map(row => { const official = 'sourceDate' in row, zone = official ? 'Europe/Madrid' : 'UTC'; return <tr key={row.id} data-fixture-id={row.id} data-competition={row.competitionId}><th scope="row">{row.competitionName}</th><td>{competitionRound(row.round, locale)}</td><td><time dateTime={row.date}>{new Date(row.date).toLocaleString(locale === 'pt' ? 'pt-BR' : 'en-US', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' })} {official ? (locale === 'pt' ? 'Espanha' : 'Spain') : 'UTC'}</time></td><td>{row.opponent}</td><td>{row.isHome ? c.home : c.away}</td><td>{['NS', 'TBD', 'PST', 'CANC', 'ABD'].includes(row.status) || row.homeGoals === null || row.awayGoals === null ? '—' : row.isHome ? `${row.homeGoals}–${row.awayGoals}` : `${row.awayGoals}–${row.homeGoals}`}</td><td>{statuses[row.status]?.[locale === 'pt' ? 0 : 1] ?? '—'}</td></tr>; })}</tbody></table></div></div>; }
