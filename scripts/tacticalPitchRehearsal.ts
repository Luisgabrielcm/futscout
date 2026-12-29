// Offline visual rehearsal of the real shared components. No database/network
// reads, no saved squads and no route added to the public application.
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {loadCatalogModule} from '../tests/helpers/loadCatalogModule'
import {SQUAD_FORMATIONS,squadSlots,type SquadFormation} from '../lib/squadBuilder'
import type {Locale} from '../lib/i18n'

const {default:Pitch}=loadCatalogModule<typeof import('../app/components/TacticalPitch')>('app/components/TacticalPitch.tsx',{})
const {default:Card}=loadCatalogModule<typeof import('../app/components/TacticalPlayerCard')>('app/components/TacticalPlayerCard.tsx',{})
const css=readFileSync('app/components/TacticalPitch.module.css','utf8')
 .replace(/\.pitch\b/g,'.tacticalPitch').replace(/\.band\b/g,'.tacticalBand').replace(/\.slot\b/g,'.tacticalSlot').replace(/:global\(([^)]+)\)/g,'$1')
const global=readFileSync('app/globals.css','utf8').replace(/^@import[^\n]+|^@source[^\n]+/gm,'')
const render=(locale:Locale)=>Object.keys(SQUAD_FORMATIONS).map(key=>{
 const formation=key as SquadFormation
 const rows=squadSlots(formation)
 return `<section class="case" data-case="${formation}" id="${formation}"><h2>${formation}</h2>`+renderToStaticMarkup(createElement(Pitch,{label:formation,rows,renderSlot:slot=>createElement(Card,{locale,name:slot.id==='0-0'?'Very Long Compound Player Name':`QA ${slot.id}`,position:slot.position,overall:slot.id==='0-0'?0:82,image:slot.id==='0-0'?'/players/musiala.png':null,href:`#${formation}`})}))+`</section>`
}).join('')
const server=createServer((req,res)=>{
 if(req.method!=='GET'){res.writeHead(405).end();return}
 if(req.url==='/players/musiala.png'){res.setHeader('Content-Type','image/png');res.end(readFileSync('public/players/musiala.png'));return}
 const locale=new URL(req.url??'/', 'http://localhost').searchParams.get('locale')==='en'?'en':'pt'
 res.setHeader('Content-Type','text/html; charset=utf-8')
 res.end(`<!doctype html><html lang="${locale}"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${global}\n${css}\nbody{margin:0}main{max-width:1440px;margin:auto;padding:16px;box-sizing:border-box}.case{width:min(100%,680px);margin:0 0 24px}.case h2{margin:12px 0}nav{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}.portraitFallback{display:flex;align-items:center;justify-content:center;background:#17271e;color:#d6b56d}h1{font-size:20px}h2{font-size:18px}</style></head><body><main><h1>QA offline · ${locale==='pt'?'Todas as formações':'All formations'}</h1><p>Dados sintéticos de teste · sem catálogo ou equipes salvas.</p><nav>${Object.keys(SQUAD_FORMATIONS).map(f=>`<a href="#${f}">${f}</a>`).join('')}</nav>${render(locale)}</main></body></html>`)
})
server.listen(35420,'127.0.0.1',()=>console.log('OFFLINE_TACTICAL_REHEARSAL_READY http://127.0.0.1:35420'))
