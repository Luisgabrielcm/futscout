import {createHash} from 'node:crypto'
import proof from './data/clubDimayor2026Authority.json'
import {competitionHash} from './clubCompetitionIntegrity'
import {clubSourceResponse} from './clubCompetitionImport'

export const nacionalFinalLeague='real-competition-api-football-239-2026-atletico-nacional'
export const nacionalFinalIdentity='api-football-239-2026-atletico-nacional-official-final-v1'
export type DimayorEvidence={version:1;kind:string;endpoint:string;captures:{key:string;raw:string;sha256:string;parameters:Record<string,string>;observedAt:string}[]}
type Team={id:number;name:string;logo?:string;country?:string;national?:boolean}
type Fixture={fixture:{id:number;date:string;status:{short:string}};league:{id:number;season:number;round:string};teams:{home:{id:number};away:{id:number}};goals:{home:number;away:number}}
type Standing={rank:number;team:Team;points:number;goalsDiff:number;group:string;all:{played:number;win:number;draw:number;lose:number;goals:{for:number;against:number}}}
type OfficialMatch={officialId:number;apiId:number;date:string;home:number;away:number;homeGoals:number;awayGoals:number;source:string}
function requireProof(ok:unknown,code:string):asserts ok {if(!ok)throw Error(code)}
const clean=(s:string)=>s.replace(/<[^>]*>/g,'').replaceAll('&amp;','&').replaceAll('&#039;',"'").trim()
const integer=(s:string)=>{requireProof(/^[+-]?\d+$/.test(s),'DIMAYOR_NUMBER_INVALID');const n=Number(s);requireProof(Number.isSafeInteger(n),'DIMAYOR_NUMBER_INVALID');return n}
const officialTeam=(name:string,crest?:string)=>{const rows=proof.teams.filter(t=>t.officialName===name&&(!crest||t.officialCrest===crest));requireProof(rows.length===1,'DIMAYOR_TEAM_IDENTITY_CHANGED');return rows[0]}

/** Offline adapter for exact captured official bytes, never a source call during rendering. */
export function readDimayor2026Final(input:{leagueId:string;providerLeagueId:number;season:number;fetchedAt:Date;teams:unknown;fixtures:unknown;official:DimayorEvidence}){
 requireProof(input.leagueId===nacionalFinalLeague&&input.providerLeagueId===239&&input.season===2026,'DIMAYOR_EDITION_NOT_ADMITTED')
 const {official}=input
 requireProof(official.version===1&&official.kind===proof.kind&&official.endpoint===proof.endpoint&&official.captures.length===proof.captures.length,'DIMAYOR_AUTHORITY_CHANGED')
 requireProof(new Set(official.captures.map(c=>c.key)).size===proof.captures.length,'DIMAYOR_CAPTURE_DUPLICATED')
 const html=new Map<string,string>()
 for(const expected of proof.captures){
  const c=official.captures.find(c=>c.key===expected.key)
  requireProof(c&&c.raw.length<1_000_000&&c.sha256===expected.sha256&&createHash('sha256').update(c.raw).digest('hex')===expected.sha256&&competitionHash(c.parameters)===competitionHash(expected.parameters)&&Number.isFinite(Date.parse(c.observedAt)),'DIMAYOR_CAPTURE_BYTES_CHANGED')
  const value=JSON.parse(c.raw) as {success:boolean;data:{html:string}}
  requireProof(value.success===true&&typeof value.data?.html==='string','DIMAYOR_CAPTURE_INVALID')
  html.set(c.key,value.data.html)
 }
 const apiTeams=clubSourceResponse(input.teams) as {team:Team}[],apiFixtures=clubSourceResponse(input.fixtures) as Fixture[]
 requireProof(apiTeams.length===20&&new Set(apiTeams.map(t=>t.team.id)).size===20&&proof.teams.every(t=>apiTeams.some(a=>a.team.id===t.providerTeamId&&a.team.name===t.providerName&&a.team.country===t.country&&a.team.national===false)),'DIMAYOR_SOURCE_PARTICIPANTS_CHANGED')
 requireProof(apiFixtures.length===420&&new Set(apiFixtures.map(m=>m.fixture.id)).size===420&&apiFixtures.every(m=>m.league.id===239&&m.league.season===2026&&['FT','AET','PEN'].includes(m.fixture.status.short)&&Date.parse(m.fixture.date)<input.fetchedAt.getTime()),'DIMAYOR_EDITION_NOT_COMPLETE')
 const parseTables=(key:string,labels:string[])=>{
  const tables=[...html.get(key)!.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/g)]
  requireProof(tables.length===labels.length,'DIMAYOR_GROUPS_CHANGED')
  return tables.map((table,index)=>{
   const headers=[...table[1].matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)].map(m=>clean(m[1]))
   requireProof(['#','Pos'].includes(headers[0])&&headers.slice(1).join('|')==='Equipo|PT|PJ|PG|PE|PP|GF|GC|DG','DIMAYOR_COLUMNS_CHANGED')
   const rows=[...table[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].filter(m=>m[1].includes('<td')).map(m=>{
    const cells=[...m[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map(c=>clean(c[1]))
    requireProof(cells.length===10,'DIMAYOR_COLUMNS_CHANGED')
    const crest=m[1].match(/<img[^>]+src=["']([^"']+)["']/)?.[1],identity=officialTeam(cells[1],crest),id=identity.providerTeamId,sourceTeam=apiTeams.find(t=>t.team.id===id)!.team
    requireProof(crest===identity.officialCrest,'DIMAYOR_TEAM_ASSET_CHANGED')
    const n=cells.map((v,i)=>i===1?0:integer(v)),row:Standing={rank:n[0],team:{id,name:cells[1],logo:sourceTeam.logo},points:n[2],goalsDiff:n[9],group:labels[index],all:{played:n[3],win:n[4],draw:n[5],lose:n[6],goals:{for:n[7],against:n[8]}}}
    requireProof(row.rank>0&&row.all.played===row.all.win+row.all.draw+row.all.lose&&row.goalsDiff===row.all.goals.for-row.all.goals.against&&[row.all.played,row.all.win,row.all.draw,row.all.lose,row.all.goals.for,row.all.goals.against].every(n=>n>=0),'DIMAYOR_TABLE_INVALID')
    return row
   })
   requireProof(new Set(rows.map(r=>r.team.id)).size===rows.length,'DIMAYOR_TEAM_DUPLICATED')
   return rows
  })
 }
 const annual=parseTables('official-annual-table',['Reclasificación 2026'])[0],apertura=parseTables('official-apertura-table',['Apertura 2026'])[0],clausura=parseTables('official-clausura-table',['Finalización 2026'])[0],groups=parseTables('official-clausura-groups',['Finalización 2026 · Grupo A','Finalización 2026 · Grupo B']),final=parseTables('official-clausura-final-table',['Finalización 2026 · Final'])[0]
 requireProof(annual.length===20&&apertura.length===20&&clausura.length===20&&groups.length===2&&groups.every(g=>g.length===4)&&final.length===2,'DIMAYOR_GROUP_SIZE_CHANGED')
 const sources=[['official-apertura-regular-matches','^Apertura - [0-9]+$'],['official-apertura-quarters-matches','^Apertura - Quarter-finals$'],['official-apertura-semis-matches','^Apertura - Semi-finals$'],['official-apertura-final-matches','^Apertura - Final$'],['official-clausura-regular-matches','^Clausura - [0-9]+$'],['official-clausura-quadrangular-matches','^Clausura - Quadrangular - [0-9]+$'],['official-clausura-final-matches','^Clausura - Final$']]
 const months=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'],matches:OfficialMatch[]=[]
 for(const[source,pattern]of sources){
  const value=html.get(source)!,tokens=[...value.matchAll(/<h4 class="fixture-date-header">([^<]+)<\/h4>|<div class="match-card">/g)];let day:string|undefined
  const phase:OfficialMatch[]=[]
  for(let i=0;i<tokens.length;i++){
   const token=tokens[i]
   if(token[1]){const d=token[1].toLowerCase().match(/(\d+) de ([a-z]+) de (\d{4})/);requireProof(d&&months.includes(d[2]),'DIMAYOR_DATE_INVALID');day=d[3]+'-'+String(months.indexOf(d[2])+1).padStart(2,'0')+'-'+d[1].padStart(2,'0');continue}
   const card=value.slice(token.index,tokens[i+1]?.index??value.length),action=card.match(/data-match-api-id="(\d+)" data-home-name="([^"]+)" data-away-name="([^"]+)"/),time=card.match(/match-card__time">([^<]+)/),score=card.match(/match-card__score finalizado">(\d+)\s*-\s*(\d+)/)
   requireProof(action&&time&&score&&day,'DIMAYOR_MATCH_INVALID')
   const home=officialTeam(action[2]).providerTeamId,away=officialTeam(action[3]).providerTeamId,candidates=apiFixtures.filter(m=>new RegExp(pattern).test(m.league.round)&&m.teams.home.id===home&&m.teams.away.id===away)
   requireProof(candidates.length===1,'DIMAYOR_FIXTURE_IDENTITY_AMBIGUOUS')
   const date=new Date(day+'T'+time[1].trim()+':00-05:00').toISOString()
   requireProof(Date.parse(date)<input.fetchedAt.getTime(),'DIMAYOR_MATCH_NOT_COMPLETE')
   phase.push({officialId:integer(action[1]),apiId:candidates[0].fixture.id,date,home,away,homeGoals:integer(score[1]),awayGoals:integer(score[2]),source})
  }
  requireProof(phase.length===proof.phaseCounts.find(p=>p.source===source)?.count,'DIMAYOR_FIXTURE_COUNT_CHANGED')
  matches.push(...phase)
 }
 requireProof(matches.length===420&&new Set(matches.map(m=>m.apiId)).size===420&&new Set(matches.map(m=>m.officialId)).size===420,'DIMAYOR_FIXTURE_SET_CHANGED')
 for(const m of matches){const api=apiFixtures.find(a=>a.fixture.id===m.apiId)!;if(m.home===1137||m.away===1137)requireProof(Date.parse(m.date)===Date.parse(api.fixture.date)&&m.homeGoals===api.goals.home&&m.awayGoals===api.goals.away,'DIMAYOR_OWN_CALENDAR_CONFLICT')}

 const regular=(name:string)=>matches.filter(m=>m.source===name)
 requireProof(dimayorTableMatchesResults(annual,matches)&&dimayorTableMatchesResults(apertura,regular('official-apertura-regular-matches'))&&dimayorTableMatchesResults(clausura,regular('official-clausura-regular-matches'))&&dimayorTableMatchesResults(final,regular('official-clausura-final-matches')),'DIMAYOR_OFFICIAL_TOTALS_CHANGED')
 for(const rows of groups){const ids=new Set(rows.map(r=>r.team.id)),part=regular('official-clausura-quadrangular-matches').filter(m=>ids.has(m.home)&&ids.has(m.away));requireProof(part.length===12&&dimayorTableMatchesResults(rows,part),'DIMAYOR_QUADRANGULAR_CHANGED')}
 const allGroups=[annual,apertura,clausura,...groups,final]
 return {payload:{league:{id:239,season:2026,name:'Primera A',country:'Colombia',standings:allGroups},authority:{provider:'DIMAYOR',kind:proof.kind,source:proof.source}},authority:{kind:proof.kind,proofHash:competitionHash(proof),captureHash:competitionHash(official)},matches}
}

export const dimayorTableMatchesResults=(rows:Standing[],selected:OfficialMatch[])=>rows.every(row=>{
  let win=0,draw=0,lose=0,gf=0,ga=0
  for(const m of selected.filter(m=>m.home===row.team.id||m.away===row.team.id)){const home=m.home===row.team.id,g=home?m.homeGoals:m.awayGoals,a=home?m.awayGoals:m.homeGoals;gf+=g;ga+=a;if(g>a)win++;else if(g<a)lose++;else draw++}
  return row.all.played===win+draw+lose&&row.all.win===win&&row.all.draw===draw&&row.all.lose===lose&&row.all.goals.for===gf&&row.all.goals.against===ga&&row.goalsDiff===gf-ga&&row.points===3*win+draw
 })
