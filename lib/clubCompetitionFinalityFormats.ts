import {clubSourceResponse} from './clubCompetitionImport'
type Match={fixture:{id:number;date:string;status:{short:string}};league:{id:number;season:number;round:string};teams:{home:{id:number};away:{id:number}};goals:{home:number;away:number}}
type Row={group:string;team:{id:number};points:number;goalsDiff:number;all:{played:number;win:number;draw:number;lose:number;goals:{for:number;against:number}}}
type Input={providerLeagueId:number;season:number;seasonEnd:string;sourceCurrent:boolean;observedAt:Date;teams:unknown;fixtures:unknown;standings:unknown}
const sameSet=(a:number[],b:number[])=>new Set(a).size===a.length&&new Set(b).size===b.length&&a.length===b.length&&a.every(id=>b.includes(id))
const groupIds=(rows:Row[])=>rows.map(r=>r.team.id)
function totals(rows:Row[],matches:Match[],played:number,offsets:Record<number,number>={}){
 return rows.every(r=>{let win=0,draw=0,lose=0,gf=0,ga=0
  const own=matches.filter(m=>m.teams.home.id===r.team.id||m.teams.away.id===r.team.id)
  for(const m of own){const home=m.teams.home.id===r.team.id,g=home?m.goals.home:m.goals.away,a=home?m.goals.away:m.goals.home;gf+=g;ga+=a;if(g>a)win++;else if(g<a)lose++;else draw++}
  return own.length===played&&r.all.played===played&&r.all.win===win&&r.all.draw===draw&&r.all.lose===lose&&r.all.goals.for===gf&&r.all.goals.against===ga&&r.goalsDiff===gf-ga&&r.points===3*win+draw+(offsets[r.team.id]??0)
 })
}
function roundRobin(matches:Match[],ids:number[],cycles:number){
 if(matches.length!==ids.length*(ids.length-1)*cycles/2)return false
 const pairs=new Map<string,number>()
 for(const m of matches){const h=m.teams.home.id,a=m.teams.away.id;if(h===a||!ids.includes(h)||!ids.includes(a))return false;const key=[h,a].sort((x,y)=>x-y).join(':');pairs.set(key,(pairs.get(key)??0)+1)}
 if(pairs.size!==ids.length*(ids.length-1)/2||[...pairs.values()].some(n=>n!==cycles))return false
 if(cycles%2===0)for(const h of ids)for(const a of ids)if(h!==a&&matches.filter(m=>m.teams.home.id===h&&m.teams.away.id===a).length!==cycles/2)return false
 return true
}
function extras(matches:Match[],expected:[number,number,number][]){return matches.length===expected.length&&expected.every(([id,h,a])=>matches.some(m=>m.fixture.id===id&&m.teams.home.id===h&&m.teams.away.id===a))}
/** Each rule is edition-scoped. Provider listing flags never prove finality. */
export function proveReviewedMultiPhaseFinal(input:Input){
 const ends:Record<number,string>={128:'2026-12-12',169:'2026-11-08',292:'2026-12-12',253:'2026-12-19',244:'2026-11-08'}
 if(input.season!==2026||input.seasonEnd!==ends[input.providerLeagueId]||input.observedAt.toISOString().slice(0,10)<=input.seasonEnd)return false
 if([128,244].includes(input.providerLeagueId)&&input.sourceCurrent!==false)return false
 const matches=clubSourceResponse(input.fixtures) as Match[],groups=(clubSourceResponse(input.standings)[0] as {league:{standings:Row[][]}}).league.standings
 const sourceTeams=(clubSourceResponse(input.teams) as {team:{id:number}}[]).map(r=>r.team.id)
 if(new Set(matches.map(m=>m.fixture.id)).size!==matches.length||new Set(sourceTeams).size!==sourceTeams.length||groups.some(g=>!g.length||!sameSet(groupIds(g),[...new Set(groupIds(g))])))return false
 if(matches.some(m=>m.league.id!==input.providerLeagueId||m.league.season!==2026||!['FT','AET','PEN'].includes(m.fixture.status.short)||!Number.isFinite(Date.parse(m.fixture.date))||Date.parse(m.fixture.date)>=input.observedAt.getTime()||!Number.isSafeInteger(m.goals.home)||!Number.isSafeInteger(m.goals.away)||m.goals.home<0||m.goals.away<0||m.teams.home.id===m.teams.away.id||!sourceTeams.includes(m.teams.home.id)||!sourceTeams.includes(m.teams.away.id)))return false
 const select=(prefix:string)=>matches.filter(m=>new RegExp('^'+prefix+' - \\d+$').test(m.league.round))
 if(input.providerLeagueId===169){
  const rows=groups[0],ids=groupIds(rows),regular=select('Regular Season')
  // CFA 29 January 2026: exact verified provider IDs; source points are preserved.
  const penalties:Record<number,number>={830:-5,844:-6,836:-5,833:-10,848:-5,837:-10,840:-6,5695:-5,1431:-7}
  return groups.length===1&&ids.length===16&&sameSet(ids,sourceTeams)&&Object.keys(penalties).every(id=>ids.includes(Number(id)))&&matches.length===240&&regular.length===240&&regular.every(m=>m.fixture.status.short==='FT')&&roundRobin(regular,ids,2)&&totals(rows,regular,30,penalties)
 }
 if(input.providerLeagueId===128){
  if(groups.length!==5||matches.length!==510||sourceTeams.length!==30)return false
  const annual=groups.find(g=>g.every(r=>r.group==='Tabla Anual'))
  if(!annual||!sameSet(groupIds(annual),sourceTeams))return false
  const allRegular:Match[]=[]
  for(const [phase,finalId,h,a] of [['Apertura',1545443,435,440],['Clausura',1654478,437,435]] as const){
   const aRows=groups.find(g=>g.every(r=>r.group===phase+' - Group A')),bRows=groups.find(g=>g.every(r=>r.group===phase+' - Group B')),regular=select(phase),knockout=matches.filter(m=>m.league.round.startsWith(phase+' - ')&&!regular.includes(m))
   if(!aRows||!bRows||aRows.length!==15||bRows.length!==15||!sameSet([...groupIds(aRows),...groupIds(bRows)],sourceTeams)||regular.length!==240||knockout.length!==15||regular.some(m=>m.fixture.status.short!=='FT'))return false
   if(!extras(knockout.filter(m=>m.league.round===phase+' - Final'),[[finalId,h,a]])||[['Round of 16',8],['Quarter-finals',4],['Semi-finals',2]].some(([round,count])=>knockout.filter(m=>m.league.round===phase+' - '+round).length!==count))return false
   for(const rows of [aRows,bRows]){
    const ids=groupIds(rows),inside=regular.filter(m=>ids.includes(m.teams.home.id)&&ids.includes(m.teams.away.id))
    if(!roundRobin(inside,ids,1)||!totals(rows,regular,16))return false
    if(ids.some(id=>regular.filter(m=>[m.teams.home.id,m.teams.away.id].includes(id)&&!(ids.includes(m.teams.home.id)&&ids.includes(m.teams.away.id))).length!==2))return false
   }
   allRegular.push(...regular)
  }
  return totals(annual,allRegular,32)
 }
 if(input.providerLeagueId===292||input.providerLeagueId===244){
  const korea=input.providerLeagueId===292,labels=korea?['K-League: Regular season','K-League: Championship Group','K-League: Relegation Group']:['Veikkausliiga','Champion Group','Relegration Group']
  if(groups.length!==3)return false
  const [base,top,bottom]=labels.map(name=>groups.find(g=>g.every(r=>r.group===name)))
  if(!base||!top||!bottom||base.length!==12||top.length!==6||bottom.length!==6||!sameSet([...groupIds(top),...groupIds(bottom)],groupIds(base))||!sameSet(groupIds(top),groupIds(base.slice(0,6)))||!sameSet(groupIds(bottom),groupIds(base.slice(6))))return false
  const regular=select('Regular Season'),champ=select('Championship Group'),releg=select('Relegation Group'),other=matches.filter(m=>!regular.includes(m)&&!champ.includes(m)&&!releg.includes(m)),expected:[number,number,number][]=korea?[[1654424,2749,2759],[1654425,2759,2749]]:[[1646596,10669,2075],[1646597,2075,10669]]
  const expectedTeams=[...new Set([...groupIds(base),...expected.flatMap(([,h,a])=>[h,a])])]
  return matches.length===(korea?230:179)&&sameSet(sourceTeams,expectedTeams)&&extras(other,expected)&&[...regular,...champ,...releg].every(m=>m.fixture.status.short==='FT')&&roundRobin(regular,groupIds(base),korea?3:2)&&roundRobin(champ,groupIds(top),korea?1:2)&&roundRobin(releg,groupIds(bottom),1)&&totals(base,regular,korea?33:22)&&totals(top,[...regular,...champ],korea?38:32)&&totals(bottom,[...regular,...releg],korea?38:27)
 }
 if(input.providerLeagueId===253){
  if(groups.length!==2||groups.some(g=>g.length!==15)||!groups.some(g=>g.every(r=>r.group==='Western Conference'))||!groups.some(g=>g.every(r=>r.group==='Eastern Conference'))||!sameSet(groups.flatMap(groupIds),sourceTeams)||sourceTeams.length!==30||matches.length!==538)return false
  const regular=select('Regular Season'),knockout=matches.filter(m=>!regular.includes(m))
  if(regular.length!==510||regular.some(m=>m.fixture.status.short!=='FT')||!extras(knockout.filter(m=>m.league.round==='Final'),[[1657004,1603,1609]])||[['Round of 32',2],['Round of 16',19],['Quarter-finals',4],['Semi-finals',2]].some(([round,count])=>knockout.filter(m=>m.league.round===round).length!==count))return false
  for(const rows of groups){const ids=groupIds(rows),inside=regular.filter(m=>ids.includes(m.teams.home.id)&&ids.includes(m.teams.away.id));if(!roundRobin(inside,ids,2)||!totals(rows,regular,34))return false
   for(const id of ids){const own=regular.filter(m=>m.teams.home.id===id||m.teams.away.id===id),cross=own.filter(m=>!(ids.includes(m.teams.home.id)&&ids.includes(m.teams.away.id)));if(own.filter(m=>m.teams.home.id===id).length!==17||cross.length!==6||new Set(cross.map(m=>m.teams.home.id===id?m.teams.away.id:m.teams.home.id)).size!==6)return false}
  }
  return true
 }
 return false
}
