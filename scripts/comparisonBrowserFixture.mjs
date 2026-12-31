import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { publicFixtureCss } from './publicFixtureCss.mjs'

// Synthetic values, isolated from every catalogue/provider/database writer.
export const comparisonFixturePlayers = [
  { slug: 'haaland', name: 'Erling Haaland', position: 'ATA', nationality: 'Norway' },
  { slug: 'mbappe', name: 'Kylian Mbappé', position: 'ATA', nationality: 'France' },
  { slug: 'keeper-one', name: 'Keeper One', position: 'GOL', nationality: 'Germany' },
  { slug: 'keeper-two', name: 'Keeper Two', position: 'GOL', nationality: 'Spain' },
  { slug: 'defender', name: 'Defender Fixture', position: 'ZAG', nationality: 'Brazil' },
  ...Array.from({ length: 19 }, (_, index) => ({ slug: 'result-' + index, name: 'Result Fixture ' + index + (index < 2 ? ' Maximiliano Antonio de Albuquerque e Vasconcelos Junior' : ''), position: 'MC', nationality: 'France' })),
].map((row, index) => ({ ...row, id: row.slug, age: 25, image: '/fixture.svg', club: 'Game Club', clubSlug: 'game-club',
  clubImageUrl: '/fixture.svg', league: 'Fixture League', leagueSlug: 'fixture-league', baseOverall: 80 + index % 10,
  potential: 90, dynamicOverall: null, marketValue: 1000000, form: null, valueTrend: null,
  secondaryPositions: [], attributes: row.position === 'GOL' ? null : { pace: 80, shooting: 81, passing: 82, dribbling: 83, defending: 84, physical: 85 },
  individualAttributes: { acceleration: 80, sprintSpeed: 81, finishing: 82 },
  goalkeeperAttributes: row.position === 'GOL' ? { diving: 80, handling: 81, kicking: 82, positioning: 83, reflexes: 84 } : null,
  confirmedAdditionalNationalities: row.slug === 'haaland' ? ['GB-ENG'] : [],
}))

export function fixtureComparisonIdentity(player, context) {
  return { slug: player.slug, name: player.name, image: player.image, nationality: player.nationality,
    additionalNationalities: player.confirmedAdditionalNationalities, club: context === 'REAL' ? 'Real Club' : player.club,
    clubImageUrl: '/fixture.svg', position: player.position, secondaryPositions: player.secondaryPositions, age: player.age,
    overall: context === 'GAME' ? player.baseOverall : null }
}

export async function buildComparisonFixture(toolingModule) {
  const tooling = createRequire(toolingModule), { build } = tooling('esbuild'), root = resolve(import.meta.dirname, '..')
  const framework = {
    'next/navigation': `import{useSyncExternalStore,useMemo}from'react';const subscribe=fn=>{addEventListener('popstate',fn);return()=>removeEventListener('popstate',fn)};const snapshot=()=>location.pathname+location.search;const commit=href=>{history.pushState(null,'',href);dispatchEvent(new PopStateEvent('popstate'))};const move=href=>window.__comparisonNavigationDelay?new Promise(resolve=>setTimeout(()=>{commit(href);resolve()},window.__comparisonNavigationDelay)):commit(href);const router={push:move,replace:href=>{history.replaceState(null,'',href);dispatchEvent(new PopStateEvent('popstate'))},back:()=>history.back(),forward:()=>history.forward(),refresh:()=>dispatchEvent(new PopStateEvent('popstate'))};export function useRouter(){return router}export function usePathname(){return useSyncExternalStore(subscribe,snapshot).split('?')[0]}export function useSearchParams(){const value=useSyncExternalStore(subscribe,snapshot);return useMemo(()=>new URLSearchParams(value.split('?')[1]||''),[value])}`,
    'next/link': `import React from'react';export default function Link({href,prefetch,children,onClick,...props}){return <a {...props} href={href} onClick={event=>{onClick?.(event);if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();history.pushState(null,'',href);dispatchEvent(new PopStateEvent('popstate'))}}>{children}</a>}`,
    'next/image': `import React from'react';export default function Image({unoptimized,priority,fill,...props}){return <img {...props}/>}`,
  }
  const result = await build({ absWorkingDir: root, bundle: true, write: false, outfile: 'fixture.js', platform: 'browser', format: 'iife',
    target: 'es2020', jsx: 'automatic', logLevel: 'silent', define: { 'process.env.NODE_ENV': '"development"', 'process.env': '{}' },
    plugins: [{ name: 'comparison-fixture', setup(builder) {
      builder.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, args => ({ path: tooling.resolve(args.path) }))
      builder.onResolve({ filter: /^next\/(navigation|link|image)$/ }, args => ({ path: args.path, namespace: 'framework' }))
      builder.onLoad({ filter: /.*/, namespace: 'framework' }, args => ({ contents: framework[args.path], loader: 'jsx', resolveDir: root }))
    } }], stdin: { resolveDir: root, loader: 'tsx', contents: `
      import React from'react';import{createRoot}from'react-dom/client';import{usePathname,useSearchParams}from'next/navigation';import Link from'next/link';
      import SiteNav from'./app/components/SiteNav';import Tray from'./app/components/ComparisonTray';import Picker from'./app/components/ComparisonPicker';
      import Summary from'./app/components/ComparisonPlayerSummary';import Comparison from'./app/components/PlayerComparison';import Card from'./app/components/PlayerCard';
      import comparisonLayout from'./app/components/ComparisonFlow.module.css';import{buttonClass}from'./app/components/UiButton';
      import ResultsBoundary from'./app/components/ComparisonResultsBoundary';
      import PlayersSearch from'./app/components/PlayersSearch';import PageNavigationScope from'./app/components/PageNavigation';
      import{normalizeSearch}from'./lib/searchNormalization';import{parsePlayersParam}from'./lib/playerSelections';import{parsePlayerCatalogParams}from'./lib/playerCatalogParams';
      import{comparisonIdentity}from'./lib/comparisonFlow';import{compareHref}from'./lib/comparisonNavigation';
      const source=${JSON.stringify(comparisonFixturePlayers)};
      function Fixture(){const path=usePathname(),params=useSearchParams(),locale=path.startsWith('/en')?'en':'pt';
        const context=params.get('context')==='REAL'||params.get('membershipContext')==='REAL'?'REAL':'GAME';
        const players=source.map(player=>({...player,club:context==='REAL'?'Real Club':player.club,transferContext:context}));
        const selected=parsePlayersParam(params.get('players')).flatMap(slug=>players.find(player=>player.slug===slug)??[]);
        const comparing=path.endsWith('/comparar'),applied=parsePlayerCatalogParams(Object.fromEntries(params));
        const rows=players.filter(player=>!applied.search||normalizeSearch(player.name).includes(normalizeSearch(applied.search)));
        return <div className="siteShell"><SiteNav locale={locale}/><div className="siteContent"><Tray locale={locale}/><PageNavigationScope locale={locale}>
          <main className={comparing?'playersPage directoryPage comparisonPage '+comparisonLayout.page:'playersPage'}><p>OFFLINE TEST FIXTURE · synthetic values</p>
          <nav aria-label="Fixture navigation">{['jogadores','clubes','ligas','favoritos','historico'].map(area=><Link key={area} href={'/'+locale+'/'+area+'?membershipContext='+context}>{area}</Link>)}</nav>
          {comparing?<><header className={comparisonLayout.header}><h1>{locale==='pt'?'Comparar jogadores':'Compare players'}</h1>
            <nav className={'comparisonTabs '+comparisonLayout.contextTabs} aria-label="Comparison context">{['GAME','REAL'].map(mode=><Link className={buttonClass(mode===context?'primary':'ghost','compact')} aria-current={mode===context?'page':undefined} key={mode} href={compareHref(locale,selected.map(player=>player.slug),{context:mode,selectionSlot:params.get('selectionSlot')==='1'?1:0,catalog:params.get('catalog')??'',statSeason:params.get('statSeason')??undefined,statA:params.get('statA')??undefined,statB:params.get('statB')??undefined,statMode:params.get('statMode')??undefined})}>{mode==='GAME'?'EA FC 27':locale==='pt'?'Vida real':'Real life'}</Link>)}</nav></header>
            <Picker locale={locale} context={context} initial={selected.map(player=>comparisonIdentity(player,context))} navigation={{catalog:params.get('catalog')??''}} initialQuery={params.get('q')??''}
              explicit={params.has('players')} initialSingleSlot={params.get('selectionSlot')==='1'?1:0}
              summaries={selected.map(player=><Summary key={player.slug} player={player} locale={locale} context={context}/>)}/>
            <ResultsBoundary locale={locale} players={selected.map(player=>player.slug)}>{selected.length===2&&<section id="comparison-results"><Comparison locale={locale} context={context} players={selected}/></section>}</ResultsBoundary>
          </>:<><h1>Catalogue fixture</h1><PlayersSearch locale={locale} applied={{...applied,membershipContext:context}} playerCount={rows.length} total={rows.length}/>
            <div className="playersGrid">{rows.map(player=><Card key={player.slug} {...player} locale={locale} catalogContext={'membershipContext='+context}/>)}</div></>}
          </main></PageNavigationScope></div></div>}
      createRoot(document.getElementById('fixture')).render(<Fixture/>);
    ` } })
  return { script: result.outputFiles.find(file => file.path.endsWith('.js')).text,
    css: await publicFixtureCss(root, toolingModule) + '\n' + (result.outputFiles.find(file => file.path.endsWith('.css'))?.text ?? ''),
    html: '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"></head><body><div id="fixture"></div><script src="/fixture.js"></script></body></html>' }
}
