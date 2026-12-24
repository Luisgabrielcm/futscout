import assert from "node:assert/strict"
import test from "node:test"
import {createElement}from"react"
import {renderToStaticMarkup}from"react-dom/server"
import{loadCatalogModule}from"../../helpers/loadCatalogModule"
import{competitionBundle}from"../../fixtures/clubCompetition"
import{readFixtureSnapshot}from"../../../lib/clubCompetitionSnapshot"
const ui=loadCatalogModule<typeof import("../../../app/components/ClubRealCompetition")>("app/components/ClubRealCompetition.tsx",{"./ClubRealCompetition.module.css":{__esModule:true,default:new Proxy({},{get:(_,key)=>String(key)})}})
for(const locale of ["pt","en"]as const)test(`${locale}: real fixture round, opponent, venue and score are team-relative`,()=>{
 const b=competitionBundle(),raw=b.fixtures[0].payload[0] as {league:{id:number;season:number}}
 const fixtures=readFixtureSnapshot([{...raw,league:{...raw.league,round:"Regular Season - 17"},goals:{home:2,away:1},fixture:{id:101,date:"2026-12-14T18:00:00Z",status:{short:"FT"}},teams:{home:{id:33,name:"Test Club 33"},away:{id:44,name:"Test Club 44"}}}],39,2026,44)!
 assert.equal(fixtures[0].round,"Regular Season - 17");assert.equal(fixtures[0].isHome,false);assert.equal(fixtures[0].opponent,"Test Club 33")
 const html=renderToStaticMarkup(createElement(ui.ClubFixtures,{locale,data:{season:2026,providerLeagueId:39,fetchedAt:new Date(b.plan.fetchedAt),fixtures}}))
 assert.match(html,/>17</);assert.match(html,/1–2/);assert.match(html,/Test Club 33/);assert.match(html,locale==="pt"?/Fora/:/Away/);assert.match(html,/UTC/)
 fixtures[0].status="PST";assert.doesNotMatch(renderToStaticMarkup(createElement(ui.ClubFixtures,{locale,data:{season:2026,providerLeagueId:39,fetchedAt:new Date(b.plan.fetchedAt),fixtures}})),/1–2/)
})
