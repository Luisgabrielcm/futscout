import assert from "node:assert/strict"
import test from "node:test"
import {assertLaLiga2026Calendar}from"../../../lib/clubCompetitionCalendar"
const id="api-football-140-2026-real-v1"
const matches=Array.from({length:20},(_,a)=>Array.from({length:20},(_,b)=>({homeId:a+1,awayId:b+1})).filter(row=>row.homeId!==row.awayId)).flat()
test("380 calendar entries do not mean 380 finished matches; reject truncation, duplicate pairs and stale standings",()=>{
 const valid={groupSizes:[20],matches,standingsPlayed:324,completed:162}
 assert.doesNotThrow(()=>assertLaLiga2026Calendar(id,valid))
 assert.throws(()=>assertLaLiga2026Calendar(id,{...valid,matches:matches.slice(1)}),/COMPLETE_CALENDAR_REQUIRED/)
 assert.throws(()=>assertLaLiga2026Calendar(id,{...valid,matches:[matches[1],...matches.slice(1)]}),/COMPLETE_CALENDAR_REQUIRED/)
 assert.throws(()=>assertLaLiga2026Calendar(id,{...valid,groupSizes:[20,20]}),/COMPLETE_CALENDAR_REQUIRED/)
 assert.throws(()=>assertLaLiga2026Calendar(id,{...valid,completed:163}),/NOT_COHERENT/)
 assert.doesNotThrow(()=>assertLaLiga2026Calendar(undefined,{...valid,matches:[]}))
})
