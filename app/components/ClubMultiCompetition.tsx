import {CompetitionName} from './CompetitionIdentity'
import NavigationDisclosure from './NavigationDisclosure'
import type { Locale } from '../../lib/i18n';
import { clubSchedule, competitionView } from '../../lib/clubMultiCompetition';
import type { VerifiedClubCompetition } from '../../lib/clubRealSeason';
import { ClubStandings } from './ClubRealCompetition';
import ClubBadge from './ClubBadge';
import LeagueLogo from './LeagueLogo';
import type { ClubMatch } from '../../lib/clubMultiCompetition';
import styles from './ClubRealCompetition.module.css';
const text = { pt: { choose: 'Competição', show: 'Mostrar', empty: 'Dados desta competição ainda não disponíveis.', edition: 'Edição', updated: 'Última atualização', all: 'Todas as competições confirmadas', phase: 'Fase / rodada', date: 'Data', opponent: 'Adversário', venue: 'Mando', status: 'Status', home: 'Casa', away: 'Fora', live: 'Jogo em andamento', next: 'Próximo confronto conhecido', last: 'Última fase registrada', sources: 'Atualização por competição' }, en: { choose: 'Competition', show: 'Show', empty: 'Data for this competition is not available yet.', edition: 'Edition', updated: 'Last updated', all: 'All confirmed competitions', phase: 'Stage / matchday', date: 'Date', opponent: 'Opponent', venue: 'Venue', status: 'Status', home: 'Home', away: 'Away', live: 'Match in progress', next: 'Next known fixture', last: 'Last reported stage', sources: 'Updates by competition' } };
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
export function ClubCompetitionSelector({ locale, competitions, path, selected, context }: {
    locale: Locale;
    competitions: VerifiedClubCompetition[];
    path: string;
    selected: string | undefined;
    context?: "GAME" | "REAL";
}) { if (!competitions.length)
    return null; const c = text[locale]; const active = competitions.find(x => String(x.providerLeagueId) === selected) ?? (selected === undefined ? competitions[0] : undefined); return <form className={styles.selector} action={path} method="get"><input type="hidden" name="tab" value="standings"/>{context && <input type="hidden" name="membershipContext" value={context}/>}<label htmlFor="club-competition" className={styles.competitionIdentity}><span className={styles.logoSlot}><LeagueLogo locale={locale} name={active?.name ?? c.choose} asset={active?.competitionAsset} size="small" /></span>{c.choose}</label><select id="club-competition" name="competition" defaultValue={selected ?? String(competitions[0].providerLeagueId)}>{selected && !competitions.some(x => String(x.providerLeagueId) === selected) && <option value={selected}>{c.empty}</option>}{competitions.map(x => <option key={x.providerLeagueId} value={x.providerLeagueId}>{x.name} · {x.edition}</option>)}</select><button type="submit">{c.show}</button></form>; }
export function ClubSelectedCompetition({ locale, competition, teamId }: {
    locale: Locale;
    competition: VerifiedClubCompetition | undefined;
    teamId: number;
}) { const c = text[locale]; if (!competition)
    return <p className="playersEmpty">{c.empty}</p>; const view = competitionView(competition, clubSchedule(teamId, [competition])); if (view.kind === 'STANDINGS')
    return <><h3 className={styles.competitionIdentity}><span className={styles.logoSlot}><LeagueLogo locale={locale} name={competition.name} asset={competition.competitionAsset} size="small" /></span><CompetitionName>{competition.name}</CompetitionName></h3>{competition.final && <p className={styles.source}>{locale === 'pt' ? 'Classificação final' : 'Final standings'} · {competition.edition} · {c.updated}: {stamp(competition.standingsFetchedAt ?? competition.fetchedAt, locale)}</p>}<ClubStandings locale={locale} competitionName={competition.name} teamId={teamId} crestByTeamId={competition.standingsCrests} data={{ season: competition.season, edition: competition.edition, providerLeagueId: competition.providerLeagueId, fetchedAt: competition.standingsFetchedAt ?? competition.fetchedAt, groups: [...view.groups] }}/></>; return <div data-domain="real" data-competition={competition.providerLeagueId} className={styles.root}><h3 className={styles.competitionIdentity}><span className={styles.logoSlot}><LeagueLogo locale={locale} name={competition.name} asset={competition.competitionAsset} size="small" /></span><CompetitionName>{competition.name}</CompetitionName></h3><p className={styles.source}>{c.edition}: {competition.edition} · {c.updated}: {stamp(competition.fetchedAt, locale)}</p>{view.kind === 'CUP_STAGE' ? <div className={styles.stage}><strong>{view.stage.kind === 'IN_PROGRESS' ? c.live : view.stage.kind === 'NEXT_REPORTED' ? c.next : c.last}</strong><p>{competitionRound(view.stage.label, locale)}</p></div> : <p className="playersEmpty">{c.empty}</p>}</div>; }
const finishedStatuses = new Set(['FT', 'AET', 'PEN', 'AWD', 'WO', 'CANC', 'ABD']);
function CalendarTable({ locale, matches, competitions, teamId, label }: {
    locale: Locale; matches: ClubMatch[]; competitions: VerifiedClubCompetition[]; teamId: number; label: string;
}) {
    const c = text[locale];
    const byId = new Map(competitions.map(competition => [competition.providerLeagueId, competition]));
    return <div className={styles.scroll} role="region" aria-label={label} tabIndex={0}><table className={`${styles.table} ${styles.calendarTable}`}>
        <thead><tr>{[c.choose, c.phase, c.date, locale === 'pt' ? 'Confronto' : 'Fixture', c.venue, c.status].map(title => <th key={title} scope="col">{title}</th>)}</tr></thead>
        <tbody>{matches.map(row => {
            const competition = byId.get(row.competitionId);
            const crests = competition?.standingsCrests;
            const official = 'sourceDate' in row;
            const zone = official ? 'Europe/Madrid' : 'UTC';
            const complete = finishedStatuses.has(row.status);
            const hasScore = !['PST', 'CANC', 'ABD', 'TBD', 'NS'].includes(row.status) && row.homeGoals !== null && row.awayGoals !== null;
            return <tr key={row.id} data-fixture-id={row.id} data-competition={row.competitionId}>
                <th scope="row"><span className={styles.fixtureIdentity}><span className={styles.logoSlot}><LeagueLogo locale={locale} name={row.competitionName} asset={competition?.competitionAsset} size="small" /></span><CompetitionName>{row.competitionName}</CompetitionName></span></th>
                <td data-label={c.phase}>{competitionRound(row.round, locale)}</td>
                <td data-label={c.date}><time dateTime={row.date}>{new Date(row.date).toLocaleString(locale === 'pt' ? 'pt-BR' : 'en-US', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' })} {official ? (locale === 'pt' ? 'Espanha' : 'Spain') : 'UTC'}</time></td>
                <td className={styles.fixtureMatchCell}><span className={styles.fixtureTeams}>
                    <span className={`${styles.fixtureTeam} ${styles.fixtureHome}`} data-own={row.homeId === teamId ? 'true' : undefined}><span className={styles.crestSlot}><ClubBadge locale={locale} name={row.home} asset={crests?.[row.homeId]} size="small" /></span><span className={styles.fixtureName}>{row.home}</span></span>
                    <span className={styles.fixtureSeparator}>{hasScore ? `${row.homeGoals} × ${row.awayGoals}` : '×'}</span>
                    <span className={styles.fixtureTeam} data-own={row.awayId === teamId ? 'true' : undefined}><span className={styles.crestSlot}><ClubBadge locale={locale} name={row.away} asset={crests?.[row.awayId]} size="small" /></span><span className={styles.fixtureName}>{row.away}</span></span>
                </span></td>
                <td data-label={c.venue}>{row.isHome ? c.home : c.away}</td>
                <td data-label={c.status}><span className={styles.fixtureStatus} data-complete={complete ? 'true' : undefined}>{statuses[row.status]?.[locale === 'pt' ? 0 : 1] ?? '—'}</span></td>
            </tr>;
        })}</tbody>
    </table></div>;
}
export function ClubAggregateCalendar({ locale, competitions, teamId }: {
    locale: Locale;
    competitions: VerifiedClubCompetition[];
    teamId: number;
}) {
    const c = text[locale];
    if (!competitions.length) return <p className="playersEmpty">{c.empty}</p>;
    const matches = clubSchedule(teamId, competitions.map(competition => competition.final
        ? { ...competition, fixtures: competition.fixtures.filter(row => finishedStatuses.has(row.status)) }
        : competition));
    const pending = matches.filter(row => !finishedStatuses.has(row.status));
    const history = matches.filter(row => finishedStatuses.has(row.status));
    const upcomingLabel = locale === 'pt' ? 'Próximos jogos e partidas pendentes' : 'Upcoming and pending fixtures';
    const historyLabel = locale === 'pt' ? 'Resultados anteriores e partidas canceladas' : 'Previous results and cancelled fixtures';
    return <div data-domain="real" data-calendar="multi" className={styles.root}>
        {pending.length
            ? <CalendarTable locale={locale} matches={pending} competitions={competitions} teamId={teamId} label={upcomingLabel} />
            : <p className="playersEmpty">{locale === 'pt' ? 'Próximos jogos ainda não divulgados' : 'Upcoming fixtures have not been announced yet'}</p>}
        {history.length > 0 && <NavigationDisclosure stateKey="club-calendar-results" className={styles.history} summary={<>{historyLabel} ({history.length})</>}>
            <CalendarTable locale={locale} matches={history} competitions={competitions} teamId={teamId} label={historyLabel} />
        </NavigationDisclosure>}
    </div>;
}
