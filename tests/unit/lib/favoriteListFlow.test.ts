import test from "node:test"
import assert from "node:assert/strict"
import { createScoutWorkspace, WORKSPACE_KEY, WORKSPACE_LIMIT, workspaceRoute, parseWorkspace, resumeWorkspaceArea } from "../../../lib/scoutWorkspace"
import { createPlayerSelectionStore, FAVORITES_KEY, COMPARISON_KEY, FAVORITES_LIMIT } from "../../../lib/playerSelections"
import { favoriteListIntent, catalogFavoriteList, withFavoriteList } from "../../../lib/favoriteListNavigation"
import { gameFavoritesExploreHref, gameFavoritesHref } from "../../../lib/favoritesNavigation"
import { playerProfileHref, playerCatalogReturnHref, playerCatalogContext, relatedPlayersHref } from "../../../lib/connectedNavigation"
import { growthPage } from "../../../lib/growthAnalytics"

function fixture() {
  const data = new Map<string,string>()
  let blocked = false
  const storage = { getItem: (key:string) => data.get(key) ?? null, setItem: (key:string,value:string) => { if (blocked) throw Error("QUOTA"); data.set(key,value) } }
  const workspace = createScoutWorkspace(() => storage)
  workspace.saveList("targets", "Atacantes")
  workspace.saveList("other", "Outra lista")
  return { data, storage, workspace, block: () => { blocked = true } }
}

test("list association is idempotent and independent of general favorites, other lists and Real resume", () => {
  const f=fixture(), favorites=createPlayerSelectionStore(()=>f.storage,FAVORITES_KEY,FAVORITES_LIMIT)
  const comparison=createPlayerSelectionStore(()=>f.storage,COMPARISON_KEY,2)
  favorites.toggle("erling-haaland");comparison.toggle("kylian-mbappe")
  f.workspace.visit("/jogadores?membershipContext=REAL&search=Rodri")
  const real=parseWorkspace(f.workspace.snapshot()).resume["REAL/jogadores"], saved=f.data.get(FAVORITES_KEY), compared=f.data.get(COMPARISON_KEY)
  assert.equal(f.workspace.setListPlayer("targets","erling-haaland",true).status,"added")
  assert.equal(f.workspace.setListPlayer("targets","erling-haaland",true).status,"unchanged")
  assert.equal(f.workspace.setListPlayer("other","erling-haaland",true).status,"added")
  assert.deepEqual(parseWorkspace(f.workspace.snapshot()).lists.map(l=>l.players),[["erling-haaland"],["erling-haaland"]])
  assert.equal(f.workspace.setListPlayer("targets","erling-haaland",false).status,"removed")
  assert.deepEqual(parseWorkspace(f.workspace.snapshot()).lists.map(l=>l.players),[[],["erling-haaland"]])
  assert.equal(f.data.get(FAVORITES_KEY),saved);assert.equal(f.data.get(COMPARISON_KEY),compared)
  assert.equal(parseWorkspace(f.workspace.snapshot()).resume["REAL/jogadores"],real)
  const reloaded=createScoutWorkspace(()=>f.storage)
  assert.deepEqual(parseWorkspace(reloaded.snapshot()).lists.map(l=>l.players),[[],["erling-haaland"]])
})

test("failed persistence never reports success or changes the list in memory or storage", () => {
  const f=fixture(),before=f.workspace.snapshot(),raw=f.data.get(WORKSPACE_KEY)
  f.block()
  assert.equal(f.workspace.setListPlayer("targets","erling-haaland",true).status,"error")
  assert.equal(f.workspace.snapshot(),before);assert.equal(f.data.get(WORKSPACE_KEY),raw)
})

test("creating a list from a player persists both in one write and keeps existing favorites independent", () => {
  const f = fixture(), favorites = createPlayerSelectionStore(() => f.storage, FAVORITES_KEY, FAVORITES_LIMIT)
  favorites.toggle("another-player")
  const original = f.data.get(FAVORITES_KEY)
  assert.equal(f.workspace.createListWithPlayer("new-list", "Bons jogadores", "erling-haaland").status, "created")
  assert.deepEqual(parseWorkspace(f.workspace.snapshot()).lists.find(list => list.id === "new-list")?.players, ["erling-haaland"])
  assert.equal(f.data.get(FAVORITES_KEY), original)
  assert.equal(f.workspace.createListWithPlayer("new-list", "Other", "another-player").status, "exists")
  assert.equal(f.workspace.createListWithPlayer("bad", "List", "../bad").status, "invalid")
  const before = f.workspace.snapshot()
  f.block()
  assert.equal(f.workspace.createListWithPlayer("unwritten", "Unwritten", "erling-haaland").status, "error")
  assert.equal(f.workspace.snapshot(), before)
  assert.equal(parseWorkspace(f.workspace.snapshot()).lists.some(list => list.id === "unwritten"), false)
})

test("new-list creation respects the shared list limit", () => {
  const f = fixture()
  for (let n = 2; n < WORKSPACE_LIMIT; n++) f.workspace.saveList(`list-${n}`, `List ${n}`)
  const before = f.workspace.snapshot()
  assert.equal(f.workspace.createListWithPlayer("extra", "Extra", "erling-haaland").status, "full")
  assert.equal(f.workspace.snapshot(), before)
})

test("full, deleted, malformed and unknown destinations never fall back or create a list", () => {
  const f=fixture()
  for(let n=0;n<FAVORITES_LIMIT;n++)assert.equal(f.workspace.setListPlayer("targets","player-"+n,true).status,"added")
  const before=f.workspace.snapshot()
  assert.equal(f.workspace.setListPlayer("targets","extra-player",true).status,"full")
  assert.equal(f.workspace.setListPlayer("unknown","extra-player",true).status,"missing")
  assert.equal(f.workspace.setListPlayer("../bad","extra-player",true).status,"invalid")
  assert.equal(f.workspace.setListPlayer("targets","../bad",false).status,"invalid")
  assert.equal(f.workspace.snapshot(),before)
  const other=createScoutWorkspace(()=>f.storage)
  other.saveList("targets","Nome atualizado")
  f.workspace.notify();assert.equal(parseWorkspace(f.workspace.snapshot()).lists[0].name,"Nome atualizado")
  other.removeList("targets");f.workspace.notify()
  assert.equal(f.workspace.setListPlayer("targets","extra-player",true).status,"missing")
  assert.equal(parseWorkspace(f.workspace.snapshot()).lists.length,1)
})

test("list intent rejects invalid, repeated and incompatible identifiers without becoming ordinary browsing", () => {
  assert.equal(favoriteListIntent(undefined),undefined)
  for(const value of ["", "../targets", "a".repeat(73), ["targets","other"], null, 1])assert.equal(favoriteListIntent(value),null)
  assert.equal(favoriteListIntent("targets"),"targets")
  assert.equal(favoriteListIntent("targets","REAL"),null)
  assert.equal(catalogFavoriteList("list=targets&list=other"),null)
  assert.equal(catalogFavoriteList("list=targets&membershipContext=REAL"),null)
  assert.equal(catalogFavoriteList("list=targets&economicContext=REAL"),null)
  assert.equal(catalogFavoriteList("search=Haaland"),undefined)
  assert.equal(withFavoriteList("search=Haaland",null),"search=Haaland&list=")
})

for(const locale of ["pt","en"] as const)test(`${locale}: explicit catalog/profile/return URLs retain only a stable list ID and valid filters`,()=>{
  const start=gameFavoritesExploreHref(locale,"membershipContext=GAME&search=Haaland","targets")
  const url=new URL(start,"https://test.invalid")
  assert.equal(url.pathname,`/${locale}/jogadores`);assert.equal(url.searchParams.get("list"),"targets")
  const catalog=withFavoriteList(playerCatalogContext(url.search.slice(1)),"targets")
  const profile=new URL(playerProfileHref(locale,"erling-haaland",catalog),url.origin)
  assert.equal(profile.searchParams.get("list"),"targets")
  assert(!new URLSearchParams(profile.searchParams.get("catalog")!).has("list"))
  assert.equal(new URL(playerCatalogReturnHref(locale,catalog),url.origin).searchParams.get("list"),"targets")
  const sorted=new URL(relatedPlayersHref(locale,{membershipContext:"GAME",sort:"age-asc",page:2},catalog),url.origin)
  assert.equal(sorted.searchParams.get("list"),"targets");assert.equal(sorted.searchParams.get("page"),"2")
  const back=new URL(gameFavoritesHref(locale,["erling-haaland"],"targets",catalog),url.origin)
  assert.equal(back.pathname,`/${locale}/favoritos`);assert.equal(back.searchParams.get("list"),"targets")
  assert.equal(back.searchParams.get("context"),"GAME");assert(!back.searchParams.has("returnTo"))
  assert.equal(new URL(gameFavoritesExploreHref(locale),url.origin).searchParams.has("list"),false)
})

test("independent navigation, saved searches and analytics never inherit the last destination",()=>{
  const f=fixture();f.workspace.visit("/jogadores?membershipContext=GAME&list=targets&search=Haaland")
  assert(!resumeWorkspaceArea(parseWorkspace(f.workspace.snapshot()),"/jogadores").includes("list="))
  assert(!workspaceRoute("/jogadores/erling-haaland?list=targets&catalog=membershipContext%3DGAME")!.href.includes("list="))
  assert.equal(growthPage("/en/jogadores","membershipContext=GAME&list=private-list")!.key.includes("private-list"),false)
})
