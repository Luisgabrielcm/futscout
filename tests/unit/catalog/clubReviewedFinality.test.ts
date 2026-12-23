import test from 'node:test'
import assert from 'node:assert/strict'
import {proveReviewedRegularSeasonFinal} from '../../../lib/clubCompetitionFinality'
const envelope=<T,>(response:T[])=>({response,errors:[],results:response.length,paging:{current:1,total:1}})
function fixture(id:113|357){
 const ids=id===113?[2166,...Array.from({length:15},(_,i)=>100+i)]:[3850,...Array.from({length:9},(_,i)=>100+i)]
 const extra=id===113?[[1649505,376,2171],[1649506,2171,376],[1653398,2171,2166],[1653399,2166,2171]]:[[1648307,3844,3850]]
 const matches: {fixture:{id:number;date:string;status:{short:string}};teams:{home:{id:number};away:{id:number}};goals:{home:number;away:number};league:{round:string}}[]=[]
 const n=ids.length,repeats=id===113?2:4
 for(let cycle=0;cycle<repeats;cycle++){
  const ring=[...ids]
  for(let r=0;r<n-1;r++){
   for(let p=0;p<n/2;p++){
    const [home,away]=cycle%2?[ring[n-1-p],ring[p]]:[ring[p],ring[n-1-p]]
    matches.push({fixture:{id:10000+matches.length,date:'2026-10-01T12:00:00Z',status:{short:'FT'}},teams:{home:{id:home},away:{id:away}},goals:{home:0,away:0},league:{round:'Regular Season - '+(cycle*(n-1)+r+1)}})
   }
   ring.splice(1,0,ring.pop()!)
  }
 }
 const rounds=(n-1)*repeats
 for(const [key,h,a] of extra)matches.push({fixture:{id:key,date:'2026-11-01T12:00:00Z',status:{short:'FT'}},teams:{home:{id:h},away:{id:a}},goals:{home:0,away:0},league:{round:'Final'}})
 return {providerLeagueId:id,season:2026,seasonEnd:id===113?'2026-12-06':'2026-11-07',sourceCurrent:false,observedAt:new Date('2026-12-23T18:00:00Z'),teams:envelope([...new Set([...ids,...extra.flatMap(([,h,a])=>[h,a])])].map(id=>({team:{id}}))),fixtures:envelope(matches),standings:envelope([{league:{standings:[ids.map(id=>({team:{id},points:rounds,goalsDiff:0,all:{played:rounds,win:0,draw:rounds,lose:0,goals:{for:0,against:0}}}))]}}])}
}
for(const id of [113,357] as const)test('reviewed '+id+' regular table excludes only the exact separate playoff',()=>{
 const input=fixture(id)
 assert(proveReviewedRegularSeasonFinal(input))
 assert(!proveReviewedRegularSeasonFinal({...input,season:2027}))
 assert(!proveReviewedRegularSeasonFinal({...input,sourceCurrent:true}))
 const pending=structuredClone(input);pending.fixtures.response[0].fixture.status.short='PST';assert(!proveReviewedRegularSeasonFinal(pending))
 const changed=structuredClone(input);changed.fixtures.response.at(-1)!.teams.home.id=99999;assert(!proveReviewedRegularSeasonFinal(changed))
 const table=structuredClone(input);table.standings.response[0].league.standings[0][0].points++;assert(!proveReviewedRegularSeasonFinal(table))
})
