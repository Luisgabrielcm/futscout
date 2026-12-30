import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {pathToFileURL} from 'node:url'
import {buildSearchFixture} from './globalSearchBrowserFixture.mjs'
const tooling=process.env.PROFILE_PLAYWRIGHT_MODULE
const fixture=tooling?buildSearchFixture(pathToFileURL(tooling).href):null
for(const locale of ['pt','en'])for(const width of [390,1280])for(const context of ['GAME','REAL'])test(`global search ${locale}/${context}/${width}px: typed intent, grouping, cancellation, keyboard and context`,{timeout:60000},async()=>{
 assert.ok(tooling,'Explicit isolated browser tooling required')
 const assets=await fixture,{chromium}=await import(pathToFileURL(tooling).href),requests=[],errors=[]
 const server=createServer((req,res)=>{
 const url=new URL(req.url,'http://fixture.invalid')
 if(url.pathname.startsWith('/api/search/')){
   requests.push({path:url.pathname,q:url.searchParams.get('q'),context:url.searchParams.get('context')})
   const q=url.searchParams.get('q'),requestContext=url.searchParams.get('context'),href=`/${locale}/jogadores?membershipContext=${requestContext}&nationality=France`
   res.setHeader('Content-Type','application/json')
   if(url.pathname.endsWith('/resolve'))return res.end(JSON.stringify({href}))
   const items=q==='Bayern'?[{kind:'clubs',label:'FC Bayern München',href:`/${locale}/clubes/bayern?membershipContext=${requestContext}`},{kind:'search',label:locale==='pt'?'Jogadores do Bayern':'Players from Bayern',href:`/${locale}/jogadores?membershipContext=${requestContext}&clubSearch=Bayern`}]:[{kind:'countries',label:q==='joao'?'STALE':q==='joao felix'?'João Félix':'France',href}]
   const send=()=>{if(!res.destroyed)res.end(JSON.stringify({items,query:q,revision:'a'.repeat(64)}))}
   if(q==='joao')setTimeout(send,900);else send()
   return
 }
 const kind=url.pathname==='/fixture.js'?'script':url.pathname==='/fixture.css'?'css':'html'
 res.setHeader('Content-Type',{script:'text/javascript',css:'text/css',html:'text/html; charset=utf-8'}[kind]);res.end(assets[kind])
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const origin=`http://127.0.0.1:${server.address().port}`
 let browser
 try{
 browser=await chromium.launch({...process.platform==='win32'?{channel:'msedge'}:{},headless:true})
 const session=await browser.newContext({viewport:{width,height:900}})
 await session.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort())
 await session.addInitScript(value=>localStorage.setItem('futscout:workspace:v2',JSON.stringify({context:value})),context)
 const page=await session.newPage();page.on('pageerror',error=>errors.push(error.message))
 await page.goto(origin+'/'+locale)
 await page.waitForFunction(expected=>document.querySelector('input[name=context]')?.value===expected,context)
 const input=page.getByRole('combobox')
 await input.fill('f');await input.fill('fran');await input.fill('frances')
 await page.getByRole('option',{name:'France',exact:true}).waitFor()
 assert.deepEqual(requests.map(r=>r.q),['frances'])
 await page.getByRole('button',{name:locale==='pt'?'Buscar':'Search',exact:true}).click()
 await page.waitForFunction(()=>window.__destination?.includes('nationality=France'))
 assert.equal(requests.at(-1).path,'/api/search/resolve');assert.equal(requests.at(-1).context,context)
 await input.fill('Bayern')
 const club=page.getByRole('option',{name:'FC Bayern München',exact:true});await club.waitFor()
 assert.equal(await page.getByRole('listbox').getByRole('option').count(),2)
 assert.equal(await club.evaluate(element=>getComputedStyle(element).textDecorationLine),'none')
 await input.press('ArrowDown');await input.press('Enter')
 await page.waitForFunction(()=>window.__destination?.includes('/clubes/bayern'))
 await input.fill('joao');await page.waitForRequest(req=>new URL(req.url()).searchParams.get('q')==='joao')
 await input.fill('joao felix');await page.getByRole('option',{name:'João Félix',exact:true}).waitFor()
 await input.press('Escape');assert.equal(await input.getAttribute('aria-expanded'),'false')
 await input.fill('frances');await page.getByRole('option',{name:'France',exact:true}).waitFor()
 const changed=context==='GAME'?'REAL':'GAME'
 await page.evaluate(value=>{localStorage.setItem('futscout:workspace:v2',JSON.stringify({context:value}));dispatchEvent(new StorageEvent('storage',{key:'futscout:workspace:v2'}))},changed)
 await page.waitForFunction(value=>document.querySelector('input[name=context]')?.value===value,changed)
 assert.ok((await page.getByRole('option').evaluateAll(options=>options.map(option=>option.getAttribute('href')))).every(href=>href.includes('membershipContext='+changed)),'No stale context options')
 await page.getByRole('option',{name:'France',exact:true}).waitFor()
 assert.ok((await page.getByRole('option',{name:'France',exact:true}).getAttribute('href')).includes('membershipContext='+changed))
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No horizontal overflow')
 assert.deepEqual(errors,[])
 }finally{await browser?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
})
