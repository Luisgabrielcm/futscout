import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {readFileSync} from 'node:fs'
import * as path from 'node:path'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'

function fixture(available=true,bytes=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.alloc(24)])){
 let reads=0
 const Slot=loadCatalogModule<typeof import('../../../app/components/ProfileAdSlot')>('app/components/ProfileAdSlot.tsx',{
  'server-only':{},
  'node:path':path,
  'node:fs':{realpathSync:(p:string)=>{if(!available)throw Error('MISSING');return p},statSync:()=>({isFile:()=>true,size:bytes.length}),readFileSync:()=>{reads++;return bytes}},
  './PlayerImage':({src,alt,width,height}:{src:string;alt:string;width?:number;height?:number})=>createElement('img',{src,alt,width,height}),
 },{process,Buffer}).default
 return{Slot,reads:()=>reads}
}

for(const locale of ['pt','en'] as const)test(`${locale}: horizontal advertisement reserves image geometry and uses its localized label`,t=>{
 const old=process.env.FUTSCOUT_PROFILE_AD_ANALYSIS;process.env.FUTSCOUT_PROFILE_AD_ANALYSIS='/ads/approved-banner.png'
 t.after(()=>{if(old===undefined)delete process.env.FUTSCOUT_PROFILE_AD_ANALYSIS;else process.env.FUTSCOUT_PROFILE_AD_ANALYSIS=old})
 const f=fixture(),html=renderToStaticMarkup(createElement(f.Slot,{locale,slot:'analysis',layout:'horizontal'})),label=locale==='pt'?'Publicidade':'Advertisement'
 assert.match(html,/profileAdvertisement--horizontal/);assert(html.includes(`aria-label="${label}"`));assert(html.includes(`>${label}</span>`));assert.match(html,/width="1200" height="200"/);assert.equal(f.reads(),1)
})

test('absent, unsafe, missing and invalid image configurations produce no empty advertisement',t=>{
 const old=process.env.FUTSCOUT_PROFILE_AD_ANALYSIS
 t.after(()=>{if(old===undefined)delete process.env.FUTSCOUT_PROFILE_AD_ANALYSIS;else process.env.FUTSCOUT_PROFILE_AD_ANALYSIS=old})
 for(const value of ['', 'https://example.test/banner.png','/ads/../secret.png','/ads/a.png?tracking=1']){process.env.FUTSCOUT_PROFILE_AD_ANALYSIS=value;const f=fixture();assert.equal(renderToStaticMarkup(createElement(f.Slot,{locale:'pt',slot:'analysis',layout:'horizontal'})),'');assert.equal(f.reads(),0)}
 process.env.FUTSCOUT_PROFILE_AD_ANALYSIS='/ads/approved-banner.png'
 for(const f of [fixture(false),fixture(true,Buffer.alloc(32))])assert.equal(renderToStaticMarkup(createElement(f.Slot,{locale:'pt',slot:'analysis',layout:'horizontal'})),'')
})

test('horizontal placement is responsive and ships no monetization scripts',()=>{
 const css=readFileSync('app/globals.css','utf8'),source=readFileSync('app/components/ProfileAdSlot.tsx','utf8')
 assert.match(css,/\.profileAdvertisementMedia[^}]*aspect-ratio: 6 \/ 1/)
 assert.match(css,/@media \(max-width: 600px\)[^}]*profileAdvertisementMedia[^}]*aspect-ratio: 3.2 \/ 1/)
 assert.doesNotMatch(source,/<script|googlesyndication|adsbygoogle|dangerouslySetInnerHTML/)
})
