import type {AccountDatabase} from './database.server'
import type {AudienceInput} from './analytics'
import {observedCohorts,observedFunnel} from './activitySummary'
import {metricPeriod} from './metricPeriods'

export async function recordAudience(db:AccountDatabase,input:AudienceInput,identity:{visitorId:string;sessionId:string;accountId?:string;country?:string;device:string;source:string},at=new Date()){
 return db.$transaction(async tx=>{
  // Server time only; timestamps supplied by a browser are never trusted.
  await tx.audienceVisitor.upsert({where:{id:identity.visitorId},create:{id:identity.visitorId,firstSeen:at,lastSeen:at,expiresAt:new Date(at.getTime()+60*86400000)},update:{lastSeen:at,expiresAt:new Date(at.getTime()+60*86400000)}})
  await tx.audienceSession.upsert({where:{id:identity.sessionId},create:{id:identity.sessionId,visitorId:identity.visitorId,startedAt:at,lastSeen:at,country:identity.country,locale:input.locale,device:identity.device,source:identity.source},update:{lastSeen:at}})
  const session=await tx.audienceSession.findUniqueOrThrow({where:{id:identity.sessionId}})
  if(session.visitorId!==identity.visitorId)throw Error('AUDIENCE_SESSION_OWNER_CHANGED')
  const event={id:input.id,type:input.type,path:input.path,context:input.context,activeMs:input.activeMs}
  const written=await tx.audienceEvent.createMany({data:[{...event,sessionId:identity.sessionId,accountId:identity.accountId,at}],skipDuplicates:true})
  return {accepted:written.count===1}
 },{maxWait:3000,timeout:5000})
}

export function metricWindow(search:URLSearchParams,now=new Date()){
 const preset=search.get('period'),resolved=preset&&preset!=='custom'?metricPeriod(preset,now):null
 const end=resolved?.end??(search.get('to')?new Date(search.get('to')!):now),start=resolved?.start??(search.get('from')?new Date(search.get('from')!):new Date(end.getTime()-30*86400000))
 if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start||end.getTime()-start.getTime()>366*86400000||end.getTime()>now.getTime()+1000)throw Error('INVALID_METRIC_WINDOW')
 const locale=search.get('locale'),context=search.get('context'),device=search.get('device'),country=search.get('country')
 if(locale&&!['pt','en'].includes(locale)||context&&!['GAME','REAL'].includes(context)||device&&!['mobile','desktop'].includes(device)||country&&!/^[A-Z]{2}$/.test(country))throw Error('INVALID_METRIC_FILTER')
 return{start,end,locale:locale??undefined,context:context??undefined,device:device??undefined,country:country??undefined}
}

export async function audienceReport(db:AccountDatabase,w:ReturnType<typeof metricWindow>){
 const session={...(w.locale?{locale:w.locale}:{}),...(w.device?{device:w.device}:{}),...(w.country?{country:w.country}:{})},where={at:{gte:w.start,lt:w.end},...(w.context?{context:w.context}:{}),session}
 const [events,users,verified,accounts,days,pages,actions,contexts,dimensions,active,cohortUsers]=await Promise.all([
  db.audienceEvent.groupBy({by:['type'],where,_count:{_all:true},_sum:{activeMs:true}}),
  db.user.count(),db.user.count({where:{emailVerified:true}}),db.user.count({where:{createdAt:{gte:w.start,lt:w.end}}}),
  db.audienceEvent.findMany({where,select:{at:true,sessionId:true,accountId:true,type:true,path:true},take:100001,orderBy:[{at:'asc'},{id:'asc'}]}),
  db.audienceEvent.groupBy({by:['path'],where:{...where,type:'page_view'},_count:{_all:true},orderBy:{_count:{path:'desc'}},take:30}),
  db.audienceEvent.groupBy({by:['type'],where:{...where,type:{notIn:['page_view','engagement']}},_count:{_all:true}}),
  db.audienceEvent.groupBy({by:['context'],where,_count:{_all:true}}),
  db.audienceSession.groupBy({by:['country','device','source','locale'],where:{startedAt:{gte:w.start,lt:w.end},...session},_count:{_all:true}}),
  db.audienceSession.findMany({where:{events:{some:where}},select:{id:true,visitorId:true,startedAt:true},take:100001}),
  db.user.findMany({where:{createdAt:{gte:w.start,lt:w.end}},select:{id:true,createdAt:true},take:100001,orderBy:{createdAt:'asc'}}),
 ])
 // Refuse a truncated aggregate rather than report an apparently complete count.
 if(days.length>100000||active.length>100000||cohortUsers.length>100000)throw Error('METRIC_WINDOW_TOO_LARGE')
 const perDay=new Map<string,{date:string;views:number;sessions:Set<string>;accounts:Set<string>}>()
 for(const e of days){const date=e.at.toISOString().slice(0,10),row=perDay.get(date)??{date,views:0,sessions:new Set<string>(),accounts:new Set<string>()};if(e.type==='page_view')row.views++;row.sessions.add(e.sessionId);if(e.accountId)row.accounts.add(e.accountId);perDay.set(date,row)}
 const visitors=new Set(active.map(x=>x.visitorId)),byVisitor=new Map<string,number>();for(const s of active)byVisitor.set(s.visitorId,(byVisitor.get(s.visitorId)??0)+1)
 const summary={registeredAccounts:users,verifiedAccounts:verified,newAccounts:accounts,estimatedVisitors:visitors.size,sessions:active.length,activeAccounts:new Set(days.flatMap(x=>x.accountId?[x.accountId]:[])).size,pageViews:events.find(x=>x.type==='page_view')?._count._all??0,activeMs:events.reduce((n,x)=>n+(x._sum.activeMs??0),0),returningBrowsers:[...byVisitor.values()].filter(n=>n>1).length}
 return{from:w.start,to:w.end,timezone:'UTC',summary,funnel:observedFunnel(days),cohorts:observedCohorts(cohortUsers,days,w.end),daily:[...perDay.values()].map(x=>({date:x.date,views:x.views,sessions:x.sessions.size,activeAccounts:x.accounts.size})),pages:pages.map(x=>({path:x.path,count:x._count._all})),actions:actions.map(x=>({type:x.type,count:x._count._all})),contexts:contexts.map(x=>({context:x.context,count:x._count._all})),dimensions:dimensions.map(x=>({...x,count:x._count._all,_count:undefined})),limitations:['Consenting browsers only; visitors and returning browsers are estimates, not people.','Multiple devices and cookie deletion can duplicate visitors.','Activity duration is bounded visible-page engagement, not total screen time.','Filtered activity does not filter the global registered-account count or cohort registration denominator.','Cohort activity is consent-based and uses exact 24h age windows; immature windows are unavailable.','Funnels describe observed ordered sessions, not person-level attribution.','Daily values use UTC.']}
}
