import {createRequire} from 'node:module'
import {publicFixtureCss} from './publicFixtureCss.mjs'
import {resolve} from 'node:path'
export async function buildSearchFixture(toolingModule){
 const tooling=createRequire(toolingModule),{build}=tooling('esbuild'),root=resolve(import.meta.dirname,'..')
 const modules={
 'next/navigation':`export function useRouter(){return{push(href){history.pushState(null,'',href);window.__destination=href}}}`,
 'next/link':`import React from 'react';export default function Link({href,children,prefetch,onClick,...props}){return <a {...props} href={href} onClick={event=>{onClick?.(event);if(event.defaultPrevented)return;event.preventDefault();history.pushState(null,'',href);window.__destination=href}}>{children}</a>}`,
 'next/image':`import React from 'react';export default function Image({unoptimized,priority,fill,...props}){return <img {...props}/>}`,
 }
 const result=await build({absWorkingDir:root,bundle:true,write:false,outfile:'fixture.js',platform:'browser',format:'iife',target:'es2020',jsx:'automatic',logLevel:'silent',define:{'process.env.NODE_ENV':'"development"','process.env.NEXT_PUBLIC_ACCOUNTS_ENABLED':'"0"','process.env.NEXT_PUBLIC_ACCOUNT_ANALYTICS_ENABLED':'"0"'},plugins:[{name:'offline-search',setup(builder){
 builder.onResolve({filter:/^(react|react-dom)(\/.*)?$/},args=>({path:tooling.resolve(args.path)}))
 builder.onResolve({filter:/^next\/(link|image|navigation)$/},args=>({path:args.path,namespace:'framework'}))
 builder.onLoad({filter:/.*/,namespace:'framework'},args=>({contents:modules[args.path],loader:'jsx',resolveDir:root}))
 }}],stdin:{resolveDir:root,loader:'tsx',contents:`import React from 'react';import{createRoot}from'react-dom/client';import HomeSearch from './app/components/HomeSearch';const locale=location.pathname.startsWith('/en')?'en':'pt';createRoot(document.getElementById('fixture')).render(<main className="homePage"><HomeSearch locale={locale}/></main>);`}})
 const css=await publicFixtureCss(root,toolingModule)
 return{script:result.outputFiles.find(file=>file.path.endsWith('.js')).text,css:css+'\n'+(result.outputFiles.find(file=>file.path.endsWith('.css'))?.text??'')+'\nmain{padding:24px;max-width:1100px;margin:auto;min-width:0}',html:'<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"></head><body><div id="fixture"></div><script src="/fixture.js"></script></body></html>'}
}
