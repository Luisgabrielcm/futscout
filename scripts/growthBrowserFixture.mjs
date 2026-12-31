import { createRequire } from 'node:module'
import { publicFixtureCss } from './publicFixtureCss.mjs'
import { resolve } from 'node:path'

// Compile the real React components into an offline browser fixture. Only Next
// navigation and script loading are adapted; no app route, DB or vendor SDK.
export async function buildGrowthFixture(toolingModule = import.meta.url) {
  const tooling = createRequire(toolingModule)
  const { build } = tooling('esbuild')
  const root = resolve(import.meta.dirname, '..')
  const modules = {
    'next/image': `import React from 'react';export default function Image({unoptimized,priority,fill,...props}){return <img {...props}/>}`,
    'next/navigation': `import {useSyncExternalStore,useMemo} from 'react';
      const subscribe = callback => {addEventListener('popstate',callback);return()=>removeEventListener('popstate',callback)};
      const snapshot = () => location.pathname+location.search;
      export function useRouter(){return{push(href){history.pushState(null,'',href);dispatchEvent(new PopStateEvent('popstate'))},refresh(){dispatchEvent(new PopStateEvent('popstate'))}}}
      export function usePathname(){return useSyncExternalStore(subscribe,snapshot).split('?')[0]}
      export function useSearchParams(){const value=useSyncExternalStore(subscribe,snapshot);return useMemo(()=>new URLSearchParams(value.split('?')[1]||''),[value])}`,
    'next/link': `import React from 'react';
      export default function Link({href,children,prefetch,onClick,...props}){return <a {...props} href={href} onClick={event=>{
        onClick?.(event);if(event.defaultPrevented)return;
        if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
        event.preventDefault();history.pushState(null,'',href);dispatchEvent(new PopStateEvent('popstate'));
      }}>{children}</a>}`,
    'next/script': `import {useEffect,useRef} from 'react';
      export default function Script({src,id,onReady}){const ready=useRef(onReady);ready.current=onReady;
        useEffect(()=>{const script=document.createElement('script');script.src=src;script.id=id;
          script.onload=()=>ready.current?.();document.body.append(script);return()=>script.remove();
        },[src,id]);return null}`,
  }
  const result = await build({
    absWorkingDir: root, bundle: true, write: false, outfile: 'fixture.js', platform: 'browser', format: 'iife', target: 'es2020', jsx: 'automatic', logLevel: 'silent',
    define: { 'process.env.NODE_ENV': '"development"','process.env.NEXT_PUBLIC_ACCOUNTS_ENABLED':'"0"','process.env.NEXT_PUBLIC_ACCOUNT_ANALYTICS_ENABLED':'"0"' },
    plugins: [{ name: 'offline-growth-fixture', setup(builder) {
      builder.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, args => ({ path: tooling.resolve(args.path) }))
      builder.onResolve({ filter: /^next\/(link|script|navigation|image)$/ }, args => ({ path: args.path, namespace: 'growth-framework' }))
      builder.onLoad({ filter: /.*/, namespace: 'growth-framework' }, args => ({ contents: modules[args.path], loader: 'jsx', resolveDir: root }))
    } }],
    stdin: { resolveDir: root, loader: 'tsx', contents: `
      import React,{StrictMode} from 'react';import{createRoot}from'react-dom/client';
      import Link from 'next/link';import{usePathname}from'next/navigation';
      import Discovery from './app/components/PlayerDiscovery';import Recent from './app/components/RecentPlayers';
      import SiteNav from './app/components/SiteNav';
      import ComparisonTray from './app/components/ComparisonTray';
      import Actions from './app/components/PlayerActions';import Measurement from './app/components/GrowthMeasurement';
      const measurementId=new URLSearchParams(location.search).get('measurement')==='off'?undefined:'G-TEST12345A';
      function Fixture(){const path=usePathname();const locale=path.startsWith('/en/')?'en':'pt';
        const slug=/\\/jogadores\\/(fixture-[ab])$/.exec(path)?.[1];
        const current=slug?{slug,name:slug==='fixture-a'?'Fixture A':'Fixture B'}:undefined;
        return <><div className="siteShell"><SiteNav locale={locale}/><div className="siteContent"><ComparisonTray locale={locale}/><main className="growthFixture"><p>OFFLINE TEST FIXTURE</p><h1>{current?.name||'Test catalog'}</h1>
          <nav aria-label="Test navigation"><Link href={'/'+locale+'/jogadores/fixture-a'}>Fixture A</Link>
            <Link href={'/'+locale+'/jogadores/fixture-b'}>Fixture B</Link></nav>
          {current&&<><Actions locale={locale} {...current}/><Discovery locale={locale} position="MC" leagueSlug="fixture-league"/></>}
          <Recent locale={locale} current={current}/></main></div></div><Measurement locale={locale} measurementId={measurementId}/></>}
      createRoot(document.getElementById('fixture')).render(<StrictMode><Fixture/></StrictMode>);
    ` },
  })
  const css = await publicFixtureCss(root,toolingModule)
  return {
    script: result.outputFiles.find(file => file.path.endsWith('.js')).text,
    css: css + '\n' + (result.outputFiles.find(file => file.path.endsWith('.css'))?.text ?? '') + '\n.growthFixture{max-width:1180px;margin:auto;padding:24px;min-width:0}.growthFixture nav{display:flex;flex-wrap:wrap;gap:16px}.growthFixture nav a{color:var(--beige-light)}',
    html: '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"></head><body><div id="fixture"></div><script src="/fixture.js"></script></body></html>',
  }
}
