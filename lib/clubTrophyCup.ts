import {competitionHash} from './clubCompetitionIntegrity'
import {realCompetitionIdentity} from './clubRealCompetitionIdentity'
import {validateClubSeasonPlan,type ClubSeasonPlan} from './clubRealSeason'
import {decisiveFinal,trophyRecord,type TrophyDecision} from './clubTrophies'

// Reviewed single-final formats only; a league-phase leader can never enter this rule.
const formats:Record<number,string>={
  2:'https://documents.uefa.com/r/Regulations-of-the-UEFA-Champions-League-2026/27/Article-22-Match-system-final-Online',
  3:'https://documents.uefa.com/r/Regulations-of-the-UEFA-Europa-League-2026/27/Article-22-Match-system-final-Online',
  848:'https://documents.uefa.com/r/Regulations-of-the-UEFA-Conference-League-2026/27/Article-22-Match-system-final-Online',
  143:'https://rfef.es/es/noticias/vuelve-la-copa-comienza-el-camino-hacia-la-cartuja',
  556:'https://rfef.es/es/noticias/la-rfef-presenta-en-estambul-la-supercopa-de-espana-2027',
}
// A completed preliminary match labelled "Final" must not become the edition's title.
// A changed official final date requires a reviewed policy update, never approximation.
const finalDates:Record<number,{day:string;source:string}>={
  2:{day:'2027-06-05',source:'https://www.uefa.com/uefachampionsleague/news/029d-1eb2d5faf53c-d67c9fed04fa-1000--2027-uefa-champions-league-final-estadio-metropolitano-m/'},
  3:{day:'2027-05-26',source:'https://www.uefa.com/uefaeuropaleague/final/'},
  848:{day:'2027-06-02',source:'https://www.uefa.com/uefaconferenceleague/final/'},
  143:{day:'2027-04-24',source:formats[143]},
  556:{day:'2027-02-06',source:formats[556]},
}

export function trophiesFromCupSeason(plan:ClubSeasonPlan,snapshotId:string):TrophyDecision{
  validateClubSeasonPlan(plan)
  const snapshot=plan.snapshots.find(s=>s.id===snapshotId)
  if(!snapshot)throw Error('TROPHY_CUP_SNAPSHOT_MISSING')
  const key='api-football-'+snapshot.providerLeagueId,identity=realCompetitionIdentity(snapshot.providerLeagueId,snapshot.season)
  const pending=(reason:string):TrophyDecision=>({state:'UNPROVED',competitionKey:key,season:snapshot.season,records:[],reasons:[reason]})
  if(!identity||identity.type!=='Cup'||snapshot.season!==2026||!formats[snapshot.providerLeagueId])return pending('CUP_CHAMPIONSHIP_FORMAT_NOT_REVIEWED')
  const fixtures=snapshot.payload.fixtures as Parameters<typeof decisiveFinal>[0],finals=fixtures.filter(f=>f.league.round==='Final')
  if(finals.length!==1)return pending('CUP_DECISIVE_FINAL_NOT_AVAILABLE')
  const match=finals[0],decision=decisiveFinal(finals),observed=snapshot.payload.observations[String(match.fixture.id)]
  if(match.fixture.date.slice(0,10)!==finalDates[snapshot.providerLeagueId]?.day)return pending('CUP_FINAL_DATE_REQUIRES_REVIEW')
  if(!decision||match.league.id!==snapshot.providerLeagueId||match.league.season!==snapshot.season||!observed||Date.parse(observed.at)<=Date.parse(match.fixture.date))return pending('CUP_FINAL_NOT_CONFIRMED')
  const metadata=snapshot.payload.metadata as {response:{seasons:{year:number;start?:string;end?:string}[]}[]}
  const edition=metadata.response[0]?.seasons.find(s=>s.year===snapshot.season),day=observed.at.slice(0,10)
  if(!edition?.start||!edition.end||day<edition.end||match.fixture.date.slice(0,10)<edition.start||match.fixture.date.slice(0,10)>edition.end)return pending('CUP_EDITION_COMPLETION_NOT_CONFIRMED')
  const records=([[decision.winner,'CHAMPION'],[decision.runnerUp,'RUNNER_UP']]as const).map(([teamId,result])=>{
    const team=match.teams.home.id===teamId?match.teams.home:match.teams.away
    return trophyRecord({teamId,teamName:team.name,competitionKey:key,competitionName:identity.name,category:[2,3,848].includes(snapshot.providerLeagueId)?'CONTINENTAL':'DOMESTIC',titleKind:'CUP',season:snapshot.season,edition:identity.edition,phase:'CHAMPIONSHIP',result,collectedAt:observed.at,
      evidence:[{provider:'API_FOOTBALL',source:'published-real-season-snapshot',hash:snapshot.contentHash,fetchedAt:observed.at,publicationId:'crsp-'+plan.contentHash}],
      decision:{rule:'REVIEWED_SINGLE_CUP_FINAL_2026_V1:'+competitionHash([formats[snapshot.providerLeagueId],finalDates[snapshot.providerLeagueId]]),fixtures:[match.fixture.id]}})
  })
  return {state:'CONFIRMED',competitionKey:key,season:snapshot.season,records,reasons:[]}
}
