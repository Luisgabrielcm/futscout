import test from 'node:test'
import assert from 'node:assert/strict'
import { NAVIGATION_MARK, freshNavigation, internalHref, navigationBackTarget, navigationMark, parseNavigationLedger,
  pushNavigation, sectionReturnHref } from '../../../lib/internalNavigation'
const origin = 'https://futscout.example'
const mark = (id: string) => ({__NA:true,tree:['preserved'],[NAVIGATION_MARK]:{session:'session',id}})

test('saved disclosure parsing is backwards compatible and accepts only known boolean state',()=>{
  const state=freshNavigation('session','one','/pt/clubes/arsenal?tab=fixtures')
  const legacy=JSON.parse(JSON.stringify(state));delete legacy.entries[0].disclosures
  assert.deepEqual(parseNavigationLedger(JSON.stringify(legacy),origin)!.entries[0].disclosures,{})
  const raw=JSON.parse(JSON.stringify(state));raw.entries[0].disclosures={'club-calendar-results':true,unknown:true}
  assert.deepEqual(parseNavigationLedger(JSON.stringify(raw),origin)!.entries[0].disclosures,{'club-calendar-results':true})
  raw.entries[0].disclosures['club-calendar-results']='true'
  assert.deepEqual(parseNavigationLedger(JSON.stringify(raw),origin)!.entries[0].disclosures,{})
})

test('internal back accepts only canonical localized same-origin public routes',()=>{
  for (const bad of ['https://outside.test/pt','//outside.test/pt','javascript:alert(1)','/pt\\evil','/pt/api/private','/en/admin','/api','/pt\n/evil',null]) assert.equal(internalHref(bad,origin),null)
  assert.equal(internalHref('/pt/jogadores?search=Haaland&page=3&sort=wage-desc&membershipContext=REAL#players',origin),'/pt/jogadores?search=Haaland&page=3&sort=wage-desc&membershipContext=REAL#players')
})
test('back preserves exact query order, pagination, selected list, context, fragment, view and scroll',()=>{
  const url='/pt/jogadores?search=haaland&sort=overall-desc&page=2&membershipContext=REAL&list=targets#players'
  const base=freshNavigation('session','catalog',url)
  base.entries[0].x=12; base.entries[0].y=1184
  base.entries[0].containers['0.1']={x:340,y:0,tag:'DIV'}
  base.entries[0].views['futscout:catalog-view:v1']='{"view":"list","columns":["club","salary"]}'
  const profile=pushNavigation(base,'profile','/pt/jogadores/erling-haaland/vida-real?list=targets')
  const back=navigationBackTarget(profile,mark('profile'),profile.entries[1].href,origin)!
  assert.equal(back.href,url);assert.equal(back.y,1184);assert.equal(back.x,12)
  assert.equal(JSON.parse(back.views['futscout:catalog-view:v1']).view,'list')
  assert.deepEqual(back.containers['0.1'],{x:340,y:0,tag:'DIV'})
  assert.equal(base.entries.length,1)
})
test('multiple depth levels, repeated URL entries and back/forward retain their own contexts',()=>{
  let state=freshNavigation('session','root','/en/clubes?membershipContext=REAL&page=3')
  state=pushNavigation(state,'club','/en/clubes/arsenal?tab=squad&membershipContext=REAL')
  state=pushNavigation(state,'player','/en/jogadores/bukayo-saka/vida-real')
  assert.equal(navigationBackTarget(state,mark('player'),state.entries[2].href,origin)?.id,'club')
  const back={...state,current:'club'}
  assert.equal(navigationBackTarget(back,mark('club'),back.entries[1].href,origin)?.id,'root')
  state=pushNavigation(state,'duplicate',state.entries[2].href)
  assert.equal(navigationBackTarget(state,mark('duplicate'),state.entries[3].href,origin)?.id,'player')
})
test('reload can restore a validated entry; copied session storage alone in a new tab cannot authorize back',()=>{
  const state=pushNavigation(freshNavigation('session','one','/pt/favoritos?context=GAME&list=my-list'),'two','/pt/jogadores?list=my-list')
  const loaded=parseNavigationLedger(JSON.stringify(state),origin)!
  assert.equal(navigationBackTarget(loaded,mark('two'),state.entries[1].href,origin)?.href,state.entries[0].href)
  for(const foreign of [null,{},mark('missing'),{[NAVIGATION_MARK]:{id:'two',session:'foreign'}}]) assert.equal(navigationBackTarget(loaded,foreign,state.entries[1].href,origin),null)
  assert.equal(navigationBackTarget(loaded,mark('two'),'/pt/another',origin),null)
})
test('malformed, oversized, external, duplicate or unbounded saved entries fail closed',()=>{
  assert.equal(parseNavigationLedger('{',origin),null)
  assert.equal(parseNavigationLedger('x'.repeat(1_000_001),origin),null)
  const state=freshNavigation('session','one','/pt/elencos?context=GAME&squad=squad-id')
  for(const changed of [{...state,version:2},{...state,current:'missing'}, {...state,entries:[{...state.entries[0],href:'https://outside.test/pt'}]}, {...state,entries:[state.entries[0],state.entries[0]]},{...state,entries:[{...state.entries[0],y:Infinity}]}]) assert.equal(parseNavigationLedger(JSON.stringify(changed),origin),null)
  assert.equal(navigationMark({__NA:true}),null)
})
test('bounded history never falls back to an unverifiable browser predecessor',()=>{
  let state=freshNavigation('session','0','/en')
  for(let i=1;i<100;i++)state=pushNavigation(state,String(i),`/en/jogadores?page=${i}`)
  assert.equal(state.entries.length,80)
  const first=state.entries[0],head={...state,current:first.id}
  assert.equal(navigationBackTarget(head,mark(first.id),first.href,origin),null)
})
test('direct fallback respects hierarchy, locale and Real/Game without an external history guess',()=>{
  for(const locale of ['pt','en'] as const){
    assert.equal(sectionReturnHref(`/${locale}/clubes/arsenal`,'membershipContext=REAL',locale),`/${locale}/clubes?membershipContext=REAL`)
    assert.equal(sectionReturnHref(`/${locale}/jogadores/erling-haaland/vida-real`,'',locale),`/${locale}/jogadores?membershipContext=REAL&economicContext=REAL`)
    assert.equal(sectionReturnHref(`/${locale}/confederacoes/uefa/1318`,'',locale),`/${locale}/confederacoes/uefa`)
    assert.equal(sectionReturnHref(`/${locale}/elencos`,'context=GAME&squad=test',locale),`/${locale}/elencos?context=GAME`)
    assert.equal(sectionReturnHref(`/${locale}/favoritos`,'context=GAME&list=test',locale),`/${locale}/favoritos?context=GAME`)
    assert.equal(sectionReturnHref(`/${locale}/jogadores`,'page=5',locale),`/${locale}`)
  }
})
