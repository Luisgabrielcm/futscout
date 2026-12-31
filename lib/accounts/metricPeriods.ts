export const METRIC_PERIODS=['custom','today','yesterday','7d','30d','90d','month','year'] as const
export function metricPeriod(value:string,now=new Date()){
 const midnight=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()))
 if(value==='today')return{start:midnight,end:now}
 if(value==='yesterday')return{start:new Date(+midnight-86400000),end:midnight}
 if(value==='month')return{start:new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1)),end:now}
 if(value==='year')return{start:new Date(Date.UTC(now.getUTCFullYear(),0,1)),end:now}
 if(['7d','30d','90d'].includes(value))return{start:new Date(+now-Number(value.slice(0,-1))*86400000),end:now}
 throw Error('INVALID_METRIC_PERIOD')
}
