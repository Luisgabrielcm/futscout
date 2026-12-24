import assert from "node:assert/strict"
import test from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { competitionBundle } from "../../fixtures/clubCompetition"
import { readFixtureSnapshot, readStandingsSnapshot } from "../../../lib/clubCompetitionSnapshot"
const ui = loadCatalogModule<typeof import("../../../app/components/ClubRealCompetition")>("app/components/ClubRealCompetition.tsx", { "./ClubRealCompetition.module.css": { __esModule: true, default: new Proxy({}, { get: (_, key) => String(key) }) } })
for (const locale of ["pt", "en"] as const) test(`${locale}: season format, groups, negative points and postponed score are explicit`, () => {
  const b=competitionBundle(), data={season:2026,providerLeagueId:39,fetchedAt:new Date(b.plan.fetchedAt),groups:readStandingsSnapshot(b.standings,39,2026,33)!,fixtures:readFixtureSnapshot(b.fixtures[0].payload,39,2026,33)!}
  const standings=renderToStaticMarkup(createElement(ui.ClubStandings,{locale,data,teamId:33}))
  assert.match(standings,/2026\/27/);assert.match(standings,/Regular season/);assert.match(standings,/>-1</)
  data.fixtures[0]={...data.fixtures[0],status:"PST",homeGoals:4,awayGoals:0}
  const fixture=renderToStaticMarkup(createElement(ui.ClubFixtures,{locale,data}))
  assert.match(fixture,locale==="pt"?/Adiada/:/Postponed/);assert.doesNotMatch(fixture,/4–0/)
  assert.match(renderToStaticMarkup(createElement(ui.ClubFixtures,{locale,data:null})),locale==="pt"?/não disponíveis/:/not available/)
  assert.match(renderToStaticMarkup(createElement(ui.ClubStandings,{locale,data:{...data,providerLeagueId:71},teamId:33})),/Temporada: 2026|Season: 2026/)
})
