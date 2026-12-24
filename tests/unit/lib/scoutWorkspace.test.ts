import assert from "node:assert/strict"
import { test } from "node:test"
import { createScoutWorkspace, parseWorkspace, resumeWorkspaceArea, savedSearchQuery, workspaceRoute } from "../../../lib/scoutWorkspace"

const epoch = Date.parse("2026-12-21T15:00:00Z")
function fixture() {
  let raw:string | null = null
  const storage = () => ({ getItem: () => raw, setItem: (_key:string, value:string) => { raw=value } })
  const store = createScoutWorkspace(storage,() => epoch)
  return { store, storage, read: () => parseWorkspace(store.snapshot(),epoch) }
}

test("search history resumes independent filters and preserves language-neutral journeys between entities",() => {
  const f=fixture()
  f.store.visit("/pt/jogadores?membershipContext=GAME&position=LD&clubState=FREE_AGENT&sort=age-asc&page=4")
  f.store.visit("/pt/clubes?membershipContext=GAME&sort=best")
  f.store.visit("/pt/jogadores/achraf-hakimi/vida-real?catalog=membershipContext%3DREAL%26position%3DLD")
  f.store.visit("/en/jogadores?membershipContext=REAL&position=ZAG&search=paris")
  f.store.visit("/en/comparar?players=achraf-hakimi%2Cjules-kounde&context=REAL&slot=1")
  const real=f.read()
  assert.equal(real.context,"REAL")
  assert.match(resumeWorkspaceArea(real,"/jogadores"),/position=ZAG.*membershipContext=REAL/)
  assert.match(resumeWorkspaceArea(real,"/comparar"),/context=REAL.*players=achraf-hakimi%2Cjules-kounde/)
  f.store.visit("/pt/jogadores/achraf-hakimi")
  const game=f.read()
  assert.equal(game.context,"GAME")
  assert.match(resumeWorkspaceArea(game,"/jogadores"),/position=LD.*clubState=FREE_AGENT.*page=4.*sort=age-asc/)
  assert.match(resumeWorkspaceArea(game,"/clubes"),/sort=best/)
  assert.equal(game.history.length,6)
  assert(game.history.every(item => !/^\/(en|pt)\//.test(item.href)))
})

test("saved searches keep authorized filters, omit pagination and replace duplicate filter sets",() => {
  const f=fixture()
  f.store.saveSearch("one","Laterais","sort=age-desc&page=4&position=LD&membershipContext=REAL&fcIq=6&fcIqLevel=plus&bogus=unsafe")
  f.store.saveSearch("two","Right backs","position=LD&membershipContext=REAL&fcIq=6&fcIqLevel=plus&sort=age-desc")
  assert.equal(f.read().searches.length,1)
  const [entry]=f.read().searches
  assert.equal(entry.name,"Right backs")
  assert.match(entry.query,/fcIqLevel=plus/)
  assert.doesNotMatch(entry.query,/page|bogus/)
  assert.match(savedSearchQuery("economicContext=REAL"),/membershipContext=REAL/)
  f.store.removeSearch(entry.id)
  assert.deepEqual(f.read().searches,[])
})

test("custom lists persist across reloads and keep membership isolated",() => {
  const {store,storage}=fixture()
  store.saveList("young","Promessas")
  store.saveList("keep","Keepers")
  store.toggleListPlayer("young","jules-kounde")
  store.toggleListPlayer("keep","thibaut-courtois")
  store.toggleListPlayer("keep","http://bad.test")
  store.saveList("young","Young players")
  const reloaded = createScoutWorkspace(storage,() => epoch)
  assert.deepEqual(JSON.parse(reloaded.listsSnapshot()),[
    {id:"young",name:"Young players",players:["jules-kounde"]},
    {id:"keep",name:"Keepers",players:["thibaut-courtois"]},
  ])
  reloaded.removeList("young")
  assert.deepEqual(JSON.parse(store.listsSnapshot()).map(({id}:{id:string})=>id),["keep"])
})

test("history clears without removing filters, lists or saved searches and deduplicates locales",() => {
  const f=fixture()
  f.store.visit("/pt/jogadores?position=LD")
  f.store.visit("/en/jogadores?position=LD")
  assert.equal(f.read().history.length,1)
  f.store.saveList("list","Test list")
  f.store.saveSearch("search","Test search","position=LD")
  f.store.clearHistory()
  assert.deepEqual(f.read().history,[])
  assert.match(resumeWorkspaceArea(f.read(),"/jogadores"),/position=LD/)
  assert.equal(f.read().lists.length,1)
  assert.equal(f.read().searches.length,1)
})

test("workspace rejects external and private routes and degrades to in-memory storage",() => {
  for(const href of ["//evil.test","https://evil.test","/pt/admin","/api/secret","/jogadores/%2e%2e","/ligas/foo/extra"])
    assert.equal(workspaceRoute(href),null)
  const f=createScoutWorkspace(() => {throw new Error("blocked")},() => epoch)
  f.visit("/pt/selecoes/ma?membershipContext=GAME&squad=111111&page=2")
  f.visit("/en/favoritos?context=REAL&list=keepers&players=a,b")
  const {history}=parseWorkspace(f.snapshot(),epoch)
  assert.deepEqual(history.map(item=>item.href),["/favoritos?context=REAL&list=keepers","/selecoes/ma?membershipContext=GAME&page=2&squad=111111"])
})
