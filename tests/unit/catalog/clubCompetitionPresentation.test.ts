import assert from "node:assert/strict"
import test from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { competitionBundle } from "../../fixtures/clubCompetition"
import { readFixtureSnapshot, readStandingsSnapshot } from "../../../lib/clubCompetitionSnapshot"
import { standingZone, standingZoneStage } from "../../../lib/clubStandingZones"
const ui = loadCatalogModule<typeof import("../../../app/components/ClubRealCompetition")>("app/components/ClubRealCompetition.tsx", {
  "./ClubRealCompetition.module.css": { __esModule: true, default: new Proxy({}, { get: (_, key) => String(key) }) },
  "../../lib/clubStandingZones": { standingZone, standingZoneStage },
  "./ClubBadge": { __esModule: true, default: ({ name, asset }: { name: string; asset?: unknown }) => createElement("span", { "data-crest": asset ? "approved" : "generic" }, name) },
})
for (const locale of ["pt", "en"] as const) test(`${locale}: season format, groups, negative points and postponed score are explicit`, () => {
  const b=competitionBundle(), data={season:2026,providerLeagueId:39,fetchedAt:new Date(b.plan.fetchedAt),groups:readStandingsSnapshot(b.standings,39,2026,33)!,fixtures:readFixtureSnapshot(b.fixtures[0].payload,39,2026,33)!}
  const standings=renderToStaticMarkup(createElement(ui.ClubStandings,{locale,data,teamId:33}))
  assert.doesNotMatch(standings,/Dados do futebol real|Real football data/);assert.match(standings,/Regular season/);assert.match(standings,/>-1</)
  assert.match(standings,/data-crest="generic"/)
  data.fixtures[0]={...data.fixtures[0],status:"PST",homeGoals:4,awayGoals:0}
  const fixture=renderToStaticMarkup(createElement(ui.ClubFixtures,{locale,data}))
  assert.match(fixture,locale==="pt"?/Adiada/:/Postponed/);assert.doesNotMatch(fixture,/4–0/)
  assert.match(renderToStaticMarkup(createElement(ui.ClubFixtures,{locale,data:null})),locale==="pt"?/não disponíveis/:/not available/)
  assert.doesNotMatch(renderToStaticMarkup(createElement(ui.ClubStandings,{locale,data:{...data,providerLeagueId:71},teamId:33})),/Temporada:|Season:/)
})
test("standings zones only follow explicit source descriptions", () => {
  const b=competitionBundle()
  const payload = structuredClone(b.standings) as { league: { standings: { description?: string }[][] } }
  const row=payload.league.standings[0][0]
  row.description="Promotion - Champions League (League phase)"
  const groups=readStandingsSnapshot(payload,39,2026,33)!
  const data={season:2026,providerLeagueId:39,fetchedAt:new Date(),groups}
  const html=renderToStaticMarkup(createElement(ui.ClubStandings,{locale:"pt",data,teamId:33,crestByTeamId:{33:{identity:{entityType:"club",provider:"test",providerEntityId:"33",assetType:"CREST"},entityId:"test",sourceUrl:"",storageUrl:"",contentHash:"",version:1,fetchedAt:"",rightsStatus:"APPROVED",displayPolicy:"DISPLAY_ALLOWED",status:"ACTIVE"} as never}}))
  assert.match(html,/data-zone="champions"/)
  assert.match(html,/data-crest="approved"/)
  assert.equal(standingZone("Promotion - Europa League"),"europa")
  assert.equal(standingZone("Promotion - Conference League"),"conference")
  assert.equal(standingZone("Relegation - Championship"),"relegation")
  assert.equal(standingZone("Promotion - Playoffs"),"promotion-playoff")
  assert.equal(standingZone(undefined),null)
})

for (const locale of ["pt", "en"] as const) test(`${locale}: zones stay inside their source group and never follow rank alone`, () => {
  const b = competitionBundle()
  const rows = readStandingsSnapshot(b.standings,39,2026,33)![0].rows
  const groups = [{ label: "Group A", rows: rows.map((row, i) => ({ ...row, description: i === 0 ? "Qualification - UEFA Europa League (League phase)" : undefined })) },
    { label: "Group B", rows: rows.map(row => ({ ...row, description: undefined })) }]
  const html = renderToStaticMarkup(createElement(ui.ClubStandings,{locale,data:{season:2026,providerLeagueId:39,fetchedAt:new Date(b.plan.fetchedAt),groups},teamId:33}))
  assert.equal((html.match(/aria-label="(?:Zonas da classificação informadas pela fonte|Standings zones reported by the source)"/g) ?? []).length,1)
  assert.equal((html.match(/<tr[^>]*data-zone=/g) ?? []).length,1)
  assert.doesNotMatch(html,/vaga conquistada|qualified|champions"|conference"|relegation"/i)
  for (const description of ["Winner", "No qualification", "", undefined]) assert.equal(standingZone(description),null)
})
