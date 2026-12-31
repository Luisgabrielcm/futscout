import test from "node:test"
import assert from "node:assert/strict"
import * as React from "react"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { createScoutWorkspace } from "../../../lib/scoutWorkspace"
import { FAVORITES_KEY, FAVORITES_LIMIT, createPlayerSelectionStore } from "../../../lib/playerSelections"
import { t } from "../../../lib/i18n"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"

function fixture(locale: "pt" | "en", listId: string | null | false = "targets") {
  const data=new Map<string,string>();let blocked=false,feedback:{text:string;listId?:string|null}={text:""}
  const storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{if(blocked)throw Error("QUOTA");data.set(k,v)}}
  const workspace=createScoutWorkspace(()=>storage);workspace.saveList("targets","Atacantes");workspace.saveList("other","Outra lista")
  const favorites=createPlayerSelectionStore(()=>storage,FAVORITES_KEY,FAVORITES_LIMIT)
  const {default:Actions}=loadCatalogModule<typeof import("../../../app/components/PlayerActions")>("app/components/PlayerActions.tsx",{
    react:{useState:()=>[feedback,(next:typeof feedback)=>{feedback=next}]},
    "./useScoutWorkspace":{scoutWorkspace:workspace,useFavoriteLists:()=>JSON.parse(workspace.listsSnapshot())},
    "./usePlayerSelections":{usePlayerMarked:(kind:string,slug:string)=>({ready:true,marked:kind==="favorites"&&JSON.parse(favorites.getSnapshot()).includes(slug),toggle:favorites.toggle})},
    "../../lib/growthAnalytics":{trackGrowthAction:()=>{}},
  })
  const tree=()=>Actions({locale,slug:"erling-haaland",name:"Erling Haaland",showLists:false,favoriteListId:listId === false ? undefined : listId})
  type ButtonProps = { disabled?: boolean; onClick: (event: { detail: number }) => void }
  const button=(kind:"list"|"global"="list")=>{const outer=tree().props.children as React.ReactElement<{children: React.ReactElement<ButtonProps>[]}>[];return outer[0].props.children[kind==="global"?0:1]}
  return {data,workspace,favorites,button,tree,html:()=>renderToStaticMarkup(tree()),block:()=>{blocked=true}}
}

for(const locale of ["pt","en"] as const){
  test(`${locale}: destination resolves the current local name and an explicit Game return, without putting the name in the URL`,()=>{
    const lists=[{id:"targets",name:"Atacantes com nome muito longo & <seguro>",players:["erling-haaland"]}]
    const {default:Banner}=loadCatalogModule<typeof import("../../../app/components/FavoriteListDestination")>("app/components/FavoriteListDestination.tsx",{
      "./useHydrationReady":{useHydrationReady:()=>true},"./useScoutWorkspace":{useFavoriteLists:()=>lists},
    })
    const html=()=>renderToStaticMarkup(createElement(Banner,{locale,listId:"targets",catalog:"membershipContext=GAME&search=Haaland"}))
    assert(html().includes("&amp; &lt;seguro&gt;"))
    const href=html().match(/href="([^"]+)"/)![1].replaceAll("&amp;","&")
    assert(href.startsWith(`/${locale}/favoritos?`));assert(href.includes("list=targets"));assert(!href.includes("nome"))
    lists[0].name="Nome atualizado";assert(html().includes("Nome atualizado"))
    lists.splice(0);assert(html().includes(t(locale,"favoriteListUnavailable")))
    assert(!html().includes("list=targets"))
  })
  test(`${locale}: list action adds a globally favorited player, confirms its destination and removes only that membership`,()=>{
    const f=fixture(locale);f.favorites.toggle("erling-haaland");f.workspace.setListPlayer("other","erling-haaland",true)
    const global=f.data.get(FAVORITES_KEY)
    assert(f.html().includes((locale === "pt" ? "+ Adicionar" : "+ Add")))
    const first=f.button().props.onClick as (e:unknown)=>void
    first({detail:1});assert(f.html().includes(t(locale,"favoriteListAdded",{name:"Atacantes"})))
    first({detail:2});assert.equal(JSON.parse(f.workspace.listsSnapshot())[0].players.length,1)
    assert(f.html().includes((locale === "pt" ? "✓ Adicionado" : "✓ Added")));assert.match(f.html(),/aria-pressed="true"/)
    ;(f.button().props.onClick as (e:unknown)=>void)({detail:1})
    assert.deepEqual(JSON.parse(f.workspace.listsSnapshot()).map((x:{players:string[]})=>x.players),[[],["erling-haaland"]])
    assert.equal(f.data.get(FAVORITES_KEY),global)
  })
  test(`${locale}: unavailable, full and write-failed destinations never report an addition or save globally`,()=>{
    const missing=fixture(locale,"unknown");assert.equal(missing.button().props.disabled,true)
    const invalid=fixture(locale,null);assert.equal(invalid.button().props.disabled,true)
    assert.equal(missing.button("global").props.disabled,false)
    assert.equal(invalid.button("global").props.disabled,false)
    const full=fixture(locale);for(let n=0;n<FAVORITES_LIMIT;n++)full.workspace.setListPlayer("targets","player-"+n,true)
    ;(full.button().props.onClick as (e:unknown)=>void)({detail:1})
    assert(full.html().includes(t(locale,"favoriteListFull",{name:"Atacantes",count:FAVORITES_LIMIT})))
    const failed=fixture(locale);failed.block();(failed.button().props.onClick as (e:unknown)=>void)({detail:1})
    assert(failed.html().includes(t(locale,"favoriteListWriteFailed")))
    assert(!failed.html().includes(t(locale,"favoriteListAdded",{name:"Atacantes"})))
    assert.equal(JSON.parse(failed.workspace.listsSnapshot())[0].players.length,0)
    for(const f of [missing,invalid,full,failed])assert.equal(f.data.has(FAVORITES_KEY),false)
  })
  test(`${locale}: ordinary browsing keeps general favoriting and never remembers a hidden list`,()=>{
    const f=fixture(locale,false);(f.button("global").props.onClick as (e:unknown)=>void)({detail:1})
    assert.equal(f.data.get(FAVORITES_KEY),'["erling-haaland"]')
    assert.equal(JSON.parse(f.workspace.listsSnapshot())[0].players.length,0)
  })
  test(`${locale}: general favorite stays available with a selected list and never adds to it`,()=>{
    const f=fixture(locale),before=f.workspace.listsSnapshot()
    assert(f.html().includes(t(locale,"☆ Favoritar")))
    assert(f.html().includes((locale === "pt" ? "+ Adicionar" : "+ Add")))
    f.button("global").props.onClick({detail:1})
    assert.equal(f.favorites.getSnapshot(),'["erling-haaland"]')
    assert.equal(f.workspace.listsSnapshot(),before)
    assert(f.html().includes(t(locale,"favoriteGeneralAdded")))
    assert.equal(f.button().props.disabled,false)
    f.button().props.onClick({detail:1})
    assert.equal(JSON.parse(f.workspace.listsSnapshot())[0].players[0],"erling-haaland")
    f.button("global").props.onClick({detail:1})
    assert.equal(f.favorites.getSnapshot(),'[]')
    assert.equal(JSON.parse(f.workspace.listsSnapshot())[0].players[0],"erling-haaland")
    assert(f.html().includes(t(locale,"favoriteGeneralRemoved")))
  })
  test(`${locale}: unavailable list does not prevent an explicit general favorite`,()=>{
    const f=fixture(locale,"unknown"),before=f.workspace.listsSnapshot()
    f.button("global").props.onClick({detail:1})
    assert.equal(f.favorites.getSnapshot(),'["erling-haaland"]')
    assert.equal(f.workspace.listsSnapshot(),before)
    assert(f.html().includes(t(locale,"favoriteGeneralAdded")))
    assert.equal(f.button().props.disabled,true)
  })
  test(`${locale}: general favorites and list capacities remain independent`,()=>{
    const fullFavorites=fixture(locale),fullList=fixture(locale)
    for(let n=0;n<FAVORITES_LIMIT;n++){
      fullFavorites.favorites.toggle("player-"+n)
      fullList.workspace.setListPlayer("targets","player-"+n,true)
    }
    const favoritesBefore=fullFavorites.favorites.getSnapshot()
    fullFavorites.button("global").props.onClick({detail:1})
    assert(fullFavorites.html().includes(t(locale,"favoriteLimit",{count:FAVORITES_LIMIT})))
    assert.equal(JSON.parse(fullFavorites.workspace.listsSnapshot())[0].players.length,0)
    fullFavorites.button().props.onClick({detail:1})
    assert.equal(fullFavorites.favorites.getSnapshot(),favoritesBefore)
    assert.deepEqual(JSON.parse(fullFavorites.workspace.listsSnapshot())[0].players,["erling-haaland"])
    const listBefore=fullList.workspace.listsSnapshot()
    fullList.button("global").props.onClick({detail:1})
    assert.equal(fullList.favorites.getSnapshot(),'["erling-haaland"]')
    assert.equal(fullList.workspace.listsSnapshot(),listBefore)
  })
}

test("player cards and profiles present list membership as an action, including creation with no lists", () => {
  let lists = [{ id: "good", name: "Jogadores bons", players: [] as string[] }]
  const { default: Menu } = loadCatalogModule<typeof import("../../../app/components/PlayerFavoriteLists")>(
    "app/components/PlayerFavoriteLists.tsx", {
      "./useScoutWorkspace": { useFavoriteLists: () => lists, scoutWorkspace: createScoutWorkspace(() => undefined) },
      "next/link": { __esModule: true, default: ({ children, href }: { children: React.ReactNode; href: string }) => createElement("a", { href }, children) },
    })
  const props = { locale: "pt" as const, slug: "erling-haaland", name: "Erling Haaland" }
  const available = renderToStaticMarkup(createElement(Menu, props))
  assert.match(available, /\+ Adicionar/)
  assert.match(available, /aria-label="Adicionar a Jogadores bons"/)
  assert.match(available, /aria-pressed="false"/)
  assert.match(available, /\+ Nova lista com este jogador/)
  lists = [{ ...lists[0], players: ["erling-haaland"] }]
  const saved = renderToStaticMarkup(createElement(Menu, props))
  assert.match(saved, /aria-label="Remover de Jogadores bons"/)
  assert.match(saved, /aria-pressed="true"/)
  lists = []
  const empty = renderToStaticMarkup(createElement(Menu, props))
  assert.match(empty, /<summary[^>]*>\+ Adicionar<\/summary>/)
  assert.doesNotMatch(empty, /<summary[^>]*>Listas<\/summary>/)
  assert.match(empty, /Você ainda não tem listas/)
  assert.match(empty, /\+ Nova lista com este jogador/)
})

for (const locale of ["pt", "en"] as const) test(`${locale}: list actions wait for hydration before accepting a click`, () => {
  const lists = [{ id: "good", name: "Scout", players: ["erling-haaland"] }]
  const props = { locale, slug: "erling-haaland", name: "Erling Haaland" }
  const load = (client?: boolean) => loadCatalogModule<typeof import("../../../app/components/PlayerFavoriteLists")>(
    "app/components/PlayerFavoriteLists.tsx", {
      "./useScoutWorkspace": { useFavoriteLists: () => lists, scoutWorkspace: createScoutWorkspace(() => undefined) },
      ...(client === undefined ? {} : { "./useHydrationReady": { useHydrationReady: () => client } }),
    }).default
  // Use the real shared hook for server markup, not a simulated hydration flag.
  const ServerMenu = load()
  const server = renderToStaticMarkup(createElement(ServerMenu, props))
  const serverButtons = [...server.matchAll(/<button\b([^>]*)>/g)]
  assert.equal(serverButtons.length, 2)
  assert(serverButtons.every(([, attributes]) => /\bdisabled=""/.test(attributes)))
  assert.match(server, /aria-pressed="true"/)
  assert.match(server, /<summary/)
  const ClientMenu = load(true)
  const client = renderToStaticMarkup(createElement(ClientMenu, props))
  assert.equal([...client.matchAll(/<button\b([^>]*)>/g)].length, 2)
  assert.doesNotMatch(client, /\bdisabled=""/)
  assert.match(client, /aria-pressed="true"/)
})
