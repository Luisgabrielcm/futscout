import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

// Compile the real React components into an offline browser fixture. Only Next
// navigation and script loading are adapted; no app route, DB or vendor SDK.
export async function buildGrowthFixture(toolingModule = import.meta.url) {
  const tooling = createRequire(toolingModule)
  const { build } = tooling('esbuild')
  const root = resolve(import.meta.dirname, '..')
  const modules = {
    'next/navigation': `import {useSyncExternalStore,useMemo} from 'react';
      const subscribe = callback => {addEventListener('popstate',callback);return()=>removeEventListener('popstate',callback)};
      const snapshot = () => location.pathname+location.search;
      export function useRouter(){return {push:href=>{history.pushState(null,"",href);dispatchEvent(new PopStateEvent("popstate"))},replace:href=>{history.replaceState(null,"",href);dispatchEvent(new PopStateEvent("popstate"))}}}
      export function usePathname(){return useSyncExternalStore(subscribe,snapshot).split('?')[0]}
      export function useSearchParams(){const value=useSyncExternalStore(subscribe,snapshot);return useMemo(()=>new URLSearchParams(value.split('?')[1]||''),[value])}`,
    'next/link': `import React from 'react';
      export default function Link({href,children,...props}){delete props.prefetch;return <a {...props} href={href} onClick={event=>{
        if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
        event.preventDefault();history.pushState(null,'',href);dispatchEvent(new PopStateEvent('popstate'));
      }}>{children}</a>}`,
    'next/script': `import {useEffect,useRef} from 'react';
      export default function Script({src,id,onReady}){const ready=useRef(onReady);ready.current=onReady;
        useEffect(()=>{const script=document.createElement('script');script.src=src;script.id=id;
          script.onload=()=>ready.current?.();document.body.append(script);return()=>script.remove();
        },[src,id]);return null}`,
    'next/image': `import React from 'react';
      export default function Image({src,alt,width,height,className,style,loading,onError,onLoad}){
        return <img src={typeof src==='string'?src:src?.src} alt={alt} width={width} height={height}
          className={className} style={style} loading={loading} onError={onError} onLoad={onLoad}/>}`,
  }
  const result = await build({
    absWorkingDir: root, bundle: true, write: false, platform: 'browser', format: 'iife', target: 'es2020', jsx: 'automatic', logLevel: 'silent',
    define: { 'process.env.NODE_ENV': '"development"' },
    plugins: [{ name: 'offline-growth-fixture', setup(builder) {
      builder.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, args => ({ path: tooling.resolve(args.path) }))
      builder.onResolve({ filter: /^next\/(link|script|navigation|image)$/ }, args => ({ path: args.path, namespace: 'growth-framework' }))
      builder.onLoad({ filter: /.*/, namespace: 'growth-framework' }, args => ({ contents: modules[args.path], loader: 'jsx', resolveDir: root }))
    } }],
    stdin: { resolveDir: root, loader: 'tsx', contents: `
      import React,{StrictMode,useEffect,useState} from 'react';import{createRoot}from'react-dom/client';
      import Link from 'next/link';import{usePathname,useSearchParams}from'next/navigation';
      import Discovery from './app/components/PlayerDiscovery';import Recent from './app/components/RecentPlayers';
      import Selection from './app/components/ComparisonSelection';import Dock from './app/components/ComparisonDock';import Goals from './app/components/ExplorationGoals';import Continuity from './app/components/CatalogContinuity';
      import Actions from './app/components/PlayerActions';import Measurement from './app/components/GrowthMeasurement';
      import Card from './app/components/PlayerCard';import{playerCatalogContext}from'./lib/connectedNavigation';
      const measurementId=new URLSearchParams(location.search).get('measurement')==='off'?undefined:'G-TEST12345A';
      function DelayedCatalog({locale,query}){const[ready,setReady]=useState(false);
        useEffect(()=>{const timer=setTimeout(()=>setReady(true),new URLSearchParams(query).has('continuity_delay')?750:0);return()=>clearTimeout(timer)},[query]);
        if(!ready)return <p data-catalog-loading="true" role="status">Loading offline catalogue</p>;
        return <section data-catalog-ready="true" style={{minHeight:2600}}><div style={{height:900}} aria-hidden="true"/>
          {['a','b'].map(id=><Card key={id} locale={locale} slug={'fixture-'+id} name={'Fixture '+id.toUpperCase()}
            age={20} position="MC" club={null} baseOverall={80} potential={85} marketValue={null}
            catalogContext={playerCatalogContext(query)||'page=1'}/>)}</section>}
      function Fixture(){const path=usePathname();const query=useSearchParams().toString();const locale=path.startsWith('/en/')?'en':'pt';
        const slug=/\\/jogadores\\/(fixture-[ab])$/.exec(path)?.[1];
        const current=slug?{slug,name:slug==='fixture-a'?'Fixture A':'Fixture B'}:undefined;
        return <><main className="growthFixture"><p>OFFLINE TEST FIXTURE</p><h1>{current?.name||'Test catalog'}</h1>
          <nav aria-label="Test navigation"><Link href={'/'+locale+'/jogadores/fixture-a'}>Fixture A</Link>
            <Link href={'/'+locale+'/jogadores/fixture-b'}>Fixture B</Link></nav>
          {current&&<><Actions locale={locale} {...current}/><Discovery locale={locale} position="MC" leagueSlug="fixture-league"/></>}
          {path.endsWith("/comparar")&&<Selection locale={locale}/>}
          {path.endsWith('/jogadores')&&<DelayedCatalog key={query} locale={locale} query={query}/>}
          <Recent locale={locale} current={current}/><Goals locale={locale} fcIqAvailable={true}/></main><Dock locale={locale}/><Continuity/><Measurement locale={locale} measurementId={measurementId}/></>}
      createRoot(document.getElementById('fixture')).render(<StrictMode><Fixture/></StrictMode>);
    ` },
  })
  const css = (await readFile(resolve(root, 'app/globals.css'), 'utf8')).replace(/^@(?:import|source)[^;]+;/gm, '')
  return {
    script: result.outputFiles[0].text,
    css: css + '\n.growthFixture{max-width:1180px;margin:auto;padding:24px;min-width:0}.growthFixture nav{display:flex;flex-wrap:wrap;gap:16px}.growthFixture nav a{color:var(--beige-light)}',
    html: '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"></head><body><div id="fixture"></div><script src="/fixture.js"></script></body></html>',
  }
}
