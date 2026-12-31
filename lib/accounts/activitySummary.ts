type Activity={sessionId:string;accountId:string|null;type:string;path:string;at:Date}
/** Observed ordered sessions, not a cross-device/person attribution model. */
export function observedFunnel(events:Activity[]){
 const names=['public_page','player_profile','favorite','organized_collection'],sets=names.map(()=>new Set<string>()),state=new Map<string,number>()
 for(const event of events){let step=state.get(event.sessionId)??0
  if(step===0&&event.type==='page_view'){sets[0].add(event.sessionId);step=1}
  if(step===1&&(event.type==='profile_open'||event.type==='page_view'&&/^\/(pt|en)\/jogadores\/[^/]+(?:\/vida-real)?$/.test(event.path))){sets[1].add(event.sessionId);step=2}
  if(step===2&&event.type==='favorite_add'){sets[2].add(event.sessionId);step=3}
  if(step===3&&['list_save','squad_save','comparison_save'].includes(event.type)){sets[3].add(event.sessionId);step=4}
  state.set(event.sessionId,step)
 }
 return names.map((step,i)=>({step,sessions:sets[i].size,fromPrevious:i&&sets[i-1].size?sets[i].size/sets[i-1].size:null}))
}
/** Account cohorts use exact 24h age windows and expose immature denominators. */
export function observedCohorts(users:{id:string;createdAt:Date}[],events:Activity[],asOf:Date){
 const activity=new Map<string,Set<number>>(),days=new Map<string,typeof users>()
 const created=new Map(users.map(user=>[user.id,user.createdAt]))
 for(const event of events){if(!event.accountId)continue;const joined=created.get(event.accountId);if(!joined)continue;const age=Math.floor((event.at.getTime()-joined.getTime())/86400000);if(age<0)continue;const set=activity.get(event.accountId)??new Set<number>();set.add(age);activity.set(event.accountId,set)}
 for(const user of users){const date=user.createdAt.toISOString().slice(0,10),set=days.get(date)??[];set.push(user);days.set(date,set)}
 return [...days].map(([date,cohort])=>({date,registered:cohort.length,retention:[1,7,30].map(day=>{const eligible=cohort.filter(user=>asOf.getTime()-user.createdAt.getTime()>=(day+1)*86400000),active=eligible.filter(user=>activity.get(user.id)?.has(day)).length;return{day,eligible:eligible.length,active,rate:eligible.length?active/eligible.length:null}})}))
}
