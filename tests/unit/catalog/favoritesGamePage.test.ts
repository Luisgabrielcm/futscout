import test from "node:test"
import assert from "node:assert/strict"
import * as React from "react"
import { createElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { gameFavoritesCatalog, gameFavoritesHref } from "../../../lib/favoritesNavigation"
import { createPlayerSelectionStore, FAVORITES_KEY, COMPARISON_KEY, FAVORITES_LIMIT } from "../../../lib/playerSelections"
import { createScoutWorkspace } from "../../../lib/scoutWorkspace"
import { t } from "../../../lib/i18n"

const link = ({ children, ...props }: { children?: ReactNode; href: string; prefetch?: boolean }) => {
  const attributes = { ...props }
  delete attributes.prefetch
  return createElement("a", attributes, children)
}

function toolbarHarness(locale: "pt" | "en", selected?: string) {
  const data = new Map<string,string>()
  const storage = { getItem:(key:string)=>data.get(key)??null, setItem:(key:string,value:string)=>{data.set(key,value)} }
  const workspace = createScoutWorkspace(()=>storage)
  workspace.saveList("targets","Atacantes")
  workspace.toggleListPlayer("targets","erling-haaland")
  workspace.saveList("other","Outra lista")
  workspace.toggleListPlayer("other","erling-haaland")
  const favorites = createPlayerSelectionStore(()=>storage,FAVORITES_KEY,FAVORITES_LIMIT)
  favorites.toggle("erling-haaland")
  const comparison = createPlayerSelectionStore(()=>storage,COMPARISON_KEY,2)
  comparison.toggle("erling-haaland")
  const states: unknown[] = [], routes:string[] = []
  let cursor=0
  const {default:View}=loadCatalogModule<typeof import("../../../app/components/FavoritesView")>("app/components/FavoritesView.tsx",{
    "next/link":link,"./FavoritesView.module.css":{},
    react:{useEffect:()=>{},useRef:()=>({current:null}),useState:(initial:unknown)=>{
      const index=cursor++;if(!(index in states))states[index]=initial
      return [states[index],(value:unknown)=>{states[index]=value}]
    }},
    "next/navigation":{useRouter:()=>({push:(url:string)=>routes.push(url),replace:(url:string)=>routes.push(url)})},
    "./usePlayerSelections":{usePlayerSelections:()=>({slugs:["erling-haaland"],ready:true,toggle:favorites.toggle})},
    "./useScoutWorkspace":{scoutWorkspace:workspace,useFavoriteLists:()=>JSON.parse(workspace.listsSnapshot())},
  },{crypto:{randomUUID:()=>"new-list"},FormData:class {constructor(private target:{name:string}){}get(){return this.target.name}}})
  function nodes(){cursor=0;const tree=View({locale,requested:["erling-haaland"],availableSlugs:["erling-haaland"],listId:selected});const result:React.ReactElement<Record<string,unknown>>[]=[]
    function walk(value:ReactNode){if(Array.isArray(value))value.forEach(walk);else if(React.isValidElement<Record<string,unknown>>(value)){result.push(value);walk(value.props.children as ReactNode)}}
    walk(tree);return result
  }
  function find(predicate:(node:React.ReactElement<Record<string,unknown>>)=>boolean){const node=nodes().find(predicate);assert(node);return node.props}
  const click=(label:string)=>{(find(n=>n.type==="button"&&n.props.children===label).onClick as ()=>void)()}
  const submit=(name:string)=>{(find(n=>n.type==="form").onSubmit as (e:unknown)=>void)({preventDefault(){},currentTarget:{name}})}
  const options=()=>{(find(n=>n.props["aria-label"]===t(locale,"favoritesListOptions")&&n.type==="button").onClick as ()=>void)()}
  return {data,workspace,nodes,find,click,submit,options,routes,favorites,comparison}
}

for(const locale of ["pt","en"] as const){
  test(`${locale}: compact toolbar creates and renames only on submit; cancel preserves every store`,()=>{
    const h=toolbarHarness(locale,"targets"),before=[...h.data]
    assert(!h.nodes().some(n=>n.type==="form"))
    h.click(t(locale,"favoritesNewList"));assert(h.nodes().some(n=>n.type==="form"))
    h.click(t(locale,"favoritesCancel"));assert.deepEqual([...h.data],before)
    h.click(t(locale,"favoritesNewList"));h.submit("Nova lista")
    assert.equal(JSON.parse(h.workspace.listsSnapshot()).find((x:{id:string})=>x.id==="new-list").name,"Nova lista")
    assert.equal(new URL(h.routes.at(-1)!,"https://test.invalid").searchParams.get("context"),"GAME")
    h.options();h.click(t(locale,"favoritesRenameList"));h.submit("Atacantes de profundidade")
    assert.equal(JSON.parse(h.workspace.listsSnapshot()).find((x:{id:string})=>x.id==="targets").name,"Atacantes de profundidade")
    assert.deepEqual(h.favorites.getSnapshot(),JSON.stringify(["erling-haaland"]))
  })
  test(`${locale}: delete requires explicit confirmation, names the list and preserves favorites, comparison and other lists`,()=>{
    const h=toolbarHarness(locale,"targets"),before=[...h.data]
    h.options();h.click(t(locale,"favoritesDeleteList"))
    assert(h.nodes().some(n=>n.props.children===t(locale,"favoritesDeleteConfirm",{name:"Atacantes"})))
    assert(h.nodes().some(n=>n.props.children===t(locale,"favoritesDeleteEffect")))
    assert.deepEqual([...h.data],before)
    h.click(t(locale,"favoritesCancel"));assert.deepEqual([...h.data],before)
    h.options();h.click(t(locale,"favoritesDeleteList"));h.click(t(locale,"favoritesDeleteList"))
    const lists=JSON.parse(h.workspace.listsSnapshot())
    assert.equal(lists.length,1);assert.equal(lists[0].id,"other");assert.deepEqual(lists[0].players,["erling-haaland"])
    assert.equal(h.data.get(FAVORITES_KEY),before.find(([key])=>key===FAVORITES_KEY)?.[1])
    assert.equal(h.data.get(COMPARISON_KEY),before.find(([key])=>key===COMPARISON_KEY)?.[1])
    assert.equal(new URL(h.routes.at(-1)!,"https://test.invalid").searchParams.has("list"),false)
  })
  test(`${locale}: default list is protected and every list is selectable without truncating its stored name`,()=>{
    const h=toolbarHarness(locale)
    const long="Atacantes de profundidade e jogadores para a próxima temporada"
    h.workspace.saveList("long",long)
    assert.equal(h.find(n=>n.props["aria-label"]===t(locale,"favoritesListOptions")).disabled,true)
    assert(h.nodes().some(n=>n.type==="option"&&Array.isArray(n.props.children)&&n.props.children[0]===long))
    assert(!h.nodes().some(n=>n.type==="form"||n.props.role==="menu"))
    const select=h.find(n=>n.type==="select")
    ;(select.onChange as (e:unknown)=>void)({target:{value:"other"}})
    assert.equal(new URL(h.routes.at(-1)!,"https://test.invalid").searchParams.get("list"),"other")
  })
}

test("favorites navigation keeps Game filters and never relabels Real filters as Game", () => {
  assert.equal(gameFavoritesCatalog("membershipContext=REAL&search=Haaland"), "")
  assert.equal(gameFavoritesCatalog("membershipContext=GAME&economicContext=REAL"), "")
  const filters = "search=Haaland&membershipContext=GAME"
  assert.equal(new URLSearchParams(gameFavoritesCatalog(filters)).get("search"), "Haaland")
  const href = new URL(gameFavoritesHref("en", ["erling-haaland"], "targets", filters), "https://example.invalid")
  assert.equal(href.pathname, "/en/favoritos")
  assert.equal(href.searchParams.get("context"), "GAME")
  assert.equal(href.searchParams.get("list"), "targets")
  assert.equal(href.searchParams.get("players"), "erling-haaland")
  assert.equal(href.searchParams.get("catalog"), gameFavoritesCatalog(filters))
})

for (const locale of ["pt", "en"] as const) {
  test(`${locale}: old Real favorites URLs redirect before any Real player read`, async () => {
    let destination = "", calls = 0
    const signal = new Error("redirect")
    const { default: Page } = loadCatalogModule<typeof import("../../../app/[locale]/favoritos/page")>("app/[locale]/favoritos/page.tsx", {
      "next/navigation": { redirect: (href: string) => { destination = href; throw signal } },
      "../../../services/playerSelectionService": { getContextualSelectedPlayers: () => { calls++; return [] } },
      "../../components/DirectoryCatalog": { DirectoryNav: () => null },
      "../../components/FavoritesView": () => null,
      "../../components/PlayerCard": () => null,
    })
    await assert.rejects(Page({ params: Promise.resolve({ locale }), searchParams: Promise.resolve({ context: "REAL", players: "erling-haaland", list: "targets", catalog: "membershipContext=REAL&search=Real" }) }), e => e === signal)
    const url = new URL(destination, "https://example.invalid")
    assert.equal(url.pathname, `/${locale}/favoritos`)
    assert.equal(url.searchParams.get("context"), "GAME")
    assert.equal(url.searchParams.get("players"), "erling-haaland")
    assert.equal(url.searchParams.get("list"), "targets")
    assert.equal(url.searchParams.has("catalog"), false)
    assert.equal(calls, 0)
  })

  test(`${locale}: header has the approved introduction and resolves only Game cards`, async () => {
    const calls: unknown[][] = []
    const { default: Page } = loadCatalogModule<typeof import("../../../app/[locale]/favoritos/page")>("app/[locale]/favoritos/page.tsx", {
      "next/navigation": { redirect: () => { throw new Error("unexpected redirect") } },
      "../../../services/playerSelectionService": { getContextualSelectedPlayers: async (...args: unknown[]) => { calls.push(args); return [{ id: "ea-239085", slug: "erling-haaland" }] } },
      "../../components/DirectoryCatalog": { DirectoryNav: () => null },
      "../../components/FavoritesView": ({ children }: { children: ReactNode }) => children,
      "../../components/PlayerCard": ({ transferContext }: { transferContext: string }) => createElement("span", { "data-context": transferContext }, "Haaland"),
    })
    const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ locale }), searchParams: Promise.resolve({ context: "GAME", players: "erling-haaland", catalog: "membershipContext=GAME&search=Haaland" }) }))
    assert(html.includes(t(locale, "favoritesIntro")))
    assert.match(html, /data-context="GAME"/)
    assert.deepEqual(JSON.parse(JSON.stringify(calls)), [[["erling-haaland"], FAVORITES_LIMIT, locale, "GAME"]])
  })

  for (const populated of [false, true]) test(`${locale}: ${populated ? "filled" : "empty"} lists keep storage and comparison intact`, () => {
    const data = new Map<string, string>()
    const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value) } }
    const workspace = createScoutWorkspace(() => storage)
    const favorites = createPlayerSelectionStore(() => storage, FAVORITES_KEY, FAVORITES_LIMIT)
    const comparison = createPlayerSelectionStore(() => storage, COMPARISON_KEY, 2)
    workspace.saveList("targets", "Alvos")
    workspace.visit("/favoritos?context=REAL&list=targets")
    if (populated) { favorites.toggle("erling-haaland"); workspace.toggleListPlayer("targets", "erling-haaland"); comparison.toggle("erling-haaland") }
    const before = [...data]
    const slugs = populated ? ["erling-haaland"] : []
    const { default: View } = loadCatalogModule<typeof import("../../../app/components/FavoritesView")>("app/components/FavoritesView.tsx", {
      "next/link": link,
      react: { ...React, useEffect: () => {} },
      "./FavoritesView.module.css": {},
      "next/navigation": { useRouter: () => ({ replace: () => {}, push: () => {} }) },
      "./usePlayerSelections": { usePlayerSelections: () => ({ slugs, ready: true, toggle: favorites.toggle }) },
      "./useScoutWorkspace": { scoutWorkspace: workspace, useFavoriteLists: () => JSON.parse(workspace.listsSnapshot()) },
    })
    const html = renderToStaticMarkup(createElement(View,{ locale, context: "REAL", requested: slugs, availableSlugs: slugs, listId: "targets", catalog: "membershipContext=REAL" }, populated ? createElement("a", { href: `/${locale}/comparar?context=GAME` }, "Comparar") : null))
    assert.doesNotMatch(html, />EA FC 27</)
    assert.doesNotMatch(html, />Vida real<|>Real life</)
    assert(html.includes(populated ? `1/${FAVORITES_LIMIT}` : t(locale,"favoritesEmptyList").replaceAll("'","&#x27;")))
    assert(html.includes(t(locale,"favoritesNewList")))
    assert(html.includes(t(locale,"favoritesListOptions")))
    const explore = [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g)].filter(match=>match[2]===t(locale,"Explorar jogadores"))
    assert.equal(explore.length,1,"one toolbar exploration link in empty and filled lists")
    assert.equal(explore[0][1].replaceAll("&amp;","&"),`/${locale}/jogadores?membershipContext=GAME&list=targets`)
    assert(html.indexOf('</select>') < html.indexOf(explore[0][0]),"list selector precedes exploration")
    assert(html.indexOf(explore[0][0]) < html.indexOf('aria-controls="favorite-list-editor"'),"exploration precedes New list in visual and keyboard order")
    assert(html.indexOf(explore[0][0]) < html.indexOf('aria-haspopup="menu"'),"exploration precedes list options")
    assert.doesNotMatch(html,/Explorar jogadores →|Explore players →/)
    assert.match(html, /<select[^>]*id="favorite-list-select"/)
    assert.match(html, /<option value="targets" selected="">Alvos \(\d\)<\/option>/)
    assert.doesNotMatch(html, /<form|<details|Gerenciar listas|Manage lists/)
    assert.deepEqual([...data], before, "render must not migrate or rewrite favorites, Real resume entries, lists or comparison")
  })
}

test("toolbar exploration keeps the same authorized catalog route without inventing return parameters",()=>{
  const {default:View}=loadCatalogModule<typeof import("../../../app/components/FavoritesView")>("app/components/FavoritesView.tsx",{
    "next/link":link,"./FavoritesView.module.css":{},react:{...React,useEffect:()=>{}},
    "next/navigation":{useRouter:()=>({replace:()=>{},push:()=>{}})},
    "./usePlayerSelections":{usePlayerSelections:()=>({slugs:[],ready:true,toggle:()=>{}})},
    "./useScoutWorkspace":{scoutWorkspace:{},useFavoriteLists:()=>[]},
  })
  const catalog="membershipContext=GAME&search=Haaland&minOverall=80"
  const html=renderToStaticMarkup(createElement(View,{locale:"en",requested:[],availableSlugs:[],catalog}))
  const href=[...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>Explore players<\/a>/g)][0]?.[1]
  assert(href)
  assert.equal(href.replaceAll("&amp;","&"),"/en/jogadores?"+gameFavoritesCatalog(catalog))
  assert.doesNotMatch(href,/context=REAL|list=|returnTo=/)
})

for (const locale of ["pt", "en"] as const) test(`${locale}: exploration preserves the requested list before local hydration without writing storage`, () => {
  const { default: View } = loadCatalogModule<typeof import("../../../app/components/FavoritesView")>("app/components/FavoritesView.tsx", {
    "next/link": link, "./FavoritesView.module.css": {}, react: { ...React, useEffect: () => {} },
    "next/navigation": { useRouter: () => ({ replace: () => { throw new Error("unexpected navigation") }, push: () => { throw new Error("unexpected navigation") } }) },
    "./usePlayerSelections": { usePlayerSelections: () => ({ slugs: [], ready: false }) },
    "./useScoutWorkspace": { scoutWorkspace: {}, useFavoriteLists: () => [] },
  })
  const html = renderToStaticMarkup(createElement(View, { locale, requested: [], availableSlugs: [], listId: "targets" }))
  const href = [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g)].find(match => match[2] === t(locale, "Explorar jogadores"))?.[1]
  assert.equal(href?.replaceAll("&amp;", "&"), `/${locale}/jogadores?membershipContext=GAME&list=targets`)
})
