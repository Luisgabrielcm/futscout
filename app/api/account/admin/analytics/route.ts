import {requireAccountAdmin} from '../../../../../lib/accounts/auth.server'
import {accountDatabase} from '../../../../../lib/accounts/database.server'
import {accountFailure,accountResponse} from '../../../../../lib/accounts/http.server'
import {audienceReport,metricWindow} from '../../../../../lib/accounts/analytics.server'
import {PRIVATE_HEADERS,AccountError} from '../../../../../lib/accounts/policy'
export async function GET(request:Request){try{
 const session=await requireAccountAdmin(request),db=accountDatabase(),params=new URL(request.url).searchParams
 let window:ReturnType<typeof metricWindow>;try{window=metricWindow(params)}catch{throw new AccountError('INVALID_METRIC_FILTER')}
 const report=await audienceReport(db,window)
 const duration=+window.end-+window.start,previous=params.get('compare')==='previous'?await audienceReport(db,{...window,start:new Date(+window.start-duration),end:window.start}):null
 await db.accountAudit.create({data:{userId:session.user.id,action:params.get('format')==='csv'?'ADMIN_AGGREGATE_EXPORT':'ADMIN_AGGREGATE_READ'}})
 if(params.get('format')==='csv'){const rows=[['date_utc','page_views','sessions','active_accounts'],...report.daily.map(x=>[x.date,String(x.views),String(x.sessions),String(x.activeAccounts)])];return new Response(rows.map(x=>x.join(',')).join('\r\n'),{headers:{...PRIVATE_HEADERS,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="futscout-aggregate.csv"'}})}
 return accountResponse({...report,previous:previous?.summary??null})
 }catch(e){return accountFailure(e)}}
