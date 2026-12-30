import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {pathToFileURL} from 'node:url'
import {buildInteractionFixture} from './interactionBrowserFixture.mjs'
const tooling=process.env.PROFILE_PLAYWRIGHT_MODULE
const fixture=tooling?buildInteractionFixture(pathToFileURL(tooling).href):null
const green='rgb(34, 197, 94)',gold='rgb(214, 181, 109)',focus='rgb(234, 215, 170)'

for(const locale of ['pt','en'])for(const width of [390,1280])for(const membership of ['GAME','REAL'])test(`shared interactions ${locale}/${membership}/${width}px`,{timeout:60000},async()=>{
 assert.ok(tooling,'Explicit isolated browser tooling required')
 const assets=await fixture,{chromium}=await import(pathToFileURL(tooling).href),errors=[]
 const server=createServer((req,res)=>{
  const pathname=new URL(req.url,'http://fixture.invalid').pathname
  if(pathname==='/fixture.svg'){res.setHeader('Content-Type','image/svg+xml');return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><circle cx="20" cy="20" r="18" fill="#d6b56d"/></svg>')}
  const kind=pathname==='/fixture.js'?'script':pathname==='/fixture.css'?'css':'html'
  res.setHeader('Content-Type',{script:'text/javascript',css:'text/css',html:'text/html; charset=utf-8'}[kind]);res.end(assets[kind])
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const origin=`http://127.0.0.1:${server.address().port}`
 let browser
 try{
  browser=await chromium.launch({...process.platform==='win32'?{channel:'msedge'}:{},headless:true})
  const context=await browser.newContext({viewport:{width,height:1000},hasTouch:width===390,isMobile:width===390})
  await context.route('**/*',route=>{
   if(new URL(route.request().url()).origin===origin)return route.continue()
   if(route.request().resourceType()==='image')return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="24" height="18"/>'})
   return route.abort()
  })
  await context.addInitScript(value=>localStorage.setItem('futscout:workspace:v2',JSON.stringify({context:value})),membership)
  const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message))
  await page.goto(origin+'/'+locale+'?membershipContext='+membership)
  const card=page.locator('[data-profile-card]').first()
  // Names are public accessibility labels from the actual shared PlayerActions component.
  const favoriteButton=card.locator('.playerActionButtons > button').first()
  await favoriteButton.waitFor({timeout:8000}).catch(error=>{assert.deepEqual(errors,[],'The isolated browser fixture must render without runtime errors');throw error});await page.waitForFunction(()=>!document.querySelector('.playerActionButtons > button')?.disabled)
  await card.locator('summary').waitFor()
  const geometry=await page.evaluate(()=>{
   const measure=()=>Object.fromEntries(['[data-profile-card]','h1','.siteNav'].map(selector=>{const box=document.querySelector(selector)?.getBoundingClientRect();return[selector,box?{x:box.x,y:box.y,width:box.width,height:box.height}:null]}))
   for(const sheet of document.styleSheets){const index=Array.from(sheet.cssRules).findIndex(rule=>rule.name==='futscout-interactions');if(index<0)continue;const source=sheet.cssRules[index].cssText,withLayer=measure();sheet.deleteRule(index);const withoutLayer=measure();sheet.insertRule(source,index);return{withLayer,withoutLayer}}
   throw Error('CENTRAL_INTERACTION_LAYER_MISSING')
  })
  assert.deepEqual(geometry.withLayer,geometry.withoutLayer,'The interaction system must preserve normal card/navigation geometry')
  assert.equal(await favoriteButton.getAttribute('aria-pressed'),'false')
  assert.equal(await card.locator('a button, a a').count(),0)
  const original=page.url();await favoriteButton.click();assert.equal(page.url(),original);assert.equal(await favoriteButton.getAttribute('aria-pressed'),'true')
  const compare=card.locator('.playerActionButtons > button').nth(1);await compare.click();assert.equal(page.url(),original);assert.equal(await compare.getAttribute('aria-pressed'),'true')
  const lists=card.locator('summary');await lists.click();assert.equal(page.url(),original)
  const list=card.getByRole('button',{name:locale==='pt'?'Adicionar a Fixture list':'Add to Fixture list',exact:true})
  const addedList=card.getByRole('button',{name:locale==='pt'?'Remover de Fixture list':'Remove from Fixture list',exact:true})
  await list.click();assert.equal(page.url(),original);assert.equal(await addedList.getAttribute('aria-pressed'),'true')
  assert((await addedList.innerText()).includes(locale==='pt'?'✓ Adicionado':'✓ Added'))
  await addedList.click();assert.equal(page.url(),original);assert.equal(await list.getAttribute('aria-pressed'),'false')
  await list.click();assert.equal(page.url(),original);assert.equal(await addedList.getAttribute('aria-pressed'),'true');await lists.click()

  // Disabled controls must absorb the physical click instead of exposing the stretched link.
  await compare.evaluate(element=>{element.disabled=true});await compare.scrollIntoViewIfNeeded();const disabledBox=await compare.boundingBox();assert.ok(disabledBox)
  await page.mouse.click(disabledBox.x+disabledBox.width/2,disabledBox.y+disabledBox.height/2);assert.equal(page.url(),original)
  assert.equal(await compare.evaluate(el=>getComputedStyle(el).cursor),'not-allowed');assert.equal(await compare.evaluate(el=>getComputedStyle(el).boxShadow),'none')
  await compare.evaluate(element=>{element.disabled=false})

  const before=await card.boundingBox();assert.ok(before)
  if(width===1280){await card.hover({position:{x:before.width/2,y:before.height-6}});await page.waitForFunction(color=>getComputedStyle(document.querySelector('[data-profile-card]')).borderTopColor===color,green);assert.deepEqual(await card.boundingBox(),before);assert.equal(await card.locator('[data-profile-card-link]').evaluate(el=>getComputedStyle(el).boxShadow),'none')}
  const position=card.locator('a.playerPosition').first(),positionColor=await position.evaluate(el=>getComputedStyle(el).color)
  await position.hover();assert.equal(await position.evaluate(el=>getComputedStyle(el).color),positionColor)

  // A late route stylesheet cannot restore underline/cursor/focus conflicts.
  await page.addStyleTag({content:'a, a span, button:hover {text-decoration:underline!important;cursor:crosshair!important} a:focus-visible, button:focus-visible {outline:0!important} button:hover {border-color:magenta!important}'})
  assert.equal(await position.evaluate(el=>getComputedStyle(el).cursor),'pointer')
  assert.equal(await position.evaluate(el=>getComputedStyle(el).textDecorationLine),'none')
  const probe=page.locator('#state-probe');await probe.scrollIntoViewIfNeeded();await page.keyboard.press('Tab');await probe.focus()
  assert.equal(await probe.evaluate(el=>el.matches(':focus-visible')),true)
  assert.equal(await probe.evaluate(el=>getComputedStyle(el).outlineColor),focus)
  assert.equal(await probe.evaluate(el=>getComputedStyle(el).outlineWidth),'2px')
  if(width===1280){await probe.hover();await page.waitForFunction(color=>getComputedStyle(document.querySelector('#state-probe')).borderTopColor===color,green)}
  const box=await probe.boundingBox();assert.ok(box);assert(box.height>=44)
  if(width===390){await probe.tap();assert.equal(await probe.textContent(),'Action 1');assert.equal(await probe.evaluate(el=>getComputedStyle(el).webkitTapHighlightColor),'rgba(214, 181, 109, 0.18)')}
  else{await page.mouse.down();await page.waitForFunction(color=>getComputedStyle(document.querySelector('#state-probe')).borderTopColor===color,gold);await page.mouse.up()}
  const staticMetric=page.locator('#static-probe .playerHeaderStat'),rest=await staticMetric.evaluate(el=>({cursor:getComputedStyle(el).cursor,transform:getComputedStyle(el).transform,border:getComputedStyle(el).borderTopColor}))
  await staticMetric.hover();assert.deepEqual(await staticMetric.evaluate(el=>({cursor:getComputedStyle(el).cursor,transform:getComputedStyle(el).transform,border:getComputedStyle(el).borderTopColor})),rest);assert.notEqual(rest.cursor,'pointer')
  await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await probe.evaluate(el=>getComputedStyle(el).transitionDuration),'0s');await page.emulateMedia({forcedColors:'active'});await page.keyboard.press('Tab');await probe.focus();assert.equal(await probe.evaluate(el=>getComputedStyle(el).outlineStyle),'solid');await page.emulateMedia({forcedColors:'none',reducedMotion:'no-preference'})

  // All empty card surface continues to open only the profile, in its original context.
  await card.scrollIntoViewIfNeeded();const surface=await card.boundingBox(),point={x:surface.x+surface.width/2,y:surface.y+surface.height-6}
  const target=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('a')?.getAttribute('href'),point)
  assert.ok(target&&new URL(target,origin).pathname.includes('/jogadores/fixture-a'),'The empty card hit target must be its actual stretched profile link')
  await Promise.all([page.waitForURL(url=>url.pathname.includes('/jogadores/fixture-a')),page.mouse.click(point.x,point.y)])
  assert.ok(new URL(page.url()).pathname.includes('/jogadores/fixture-a'))
  assert.equal(new URL(page.url()).pathname.endsWith('/vida-real'),membership==='REAL')
  for(const selector of ['.cardClubLink','.cardNationality a','.cardPositions a','.cardTeamLeague']){
   const link=card.locator(selector).first(),href=await link.getAttribute('href');assert.ok(href)
   await Promise.all([page.waitForURL(url=>url.pathname===new URL(href,origin).pathname),link.click()]);assert.equal(new URL(page.url()).pathname,new URL(href,origin).pathname);assert.equal(new URL(page.url()).searchParams.get('membershipContext'),membership);assert(!new URL(page.url()).pathname.includes('/jogadores/fixture-a'))
  }
  const roleCode=await page.locator('#roles-probe').getAttribute('data-role-code')
  for(const href of await page.locator('#roles-probe a').evaluateAll(links=>links.map(link=>link.href))){const params=new URL(href).searchParams;assert.equal(params.get('membershipContext'),membership);assert.equal(params.get('position'),'LD');assert.equal(params.get('fcIq'),roleCode)}
  assert((await page.locator('.playStyleTitle a').count())>0)
  assert.equal(await page.locator('#roles-probe a').first().evaluate(el=>getComputedStyle(el).textDecorationLine),'none')
  const tabs=page.getByRole('tab');await tabs.first().press('ArrowRight')
  await page.waitForFunction(()=>document.querySelectorAll('[role="tab"]')[1].getAttribute('aria-selected')==='true')
  assert.equal(await tabs.nth(1).evaluate(el=>getComputedStyle(el).backgroundColor),green)
  assert.equal(await tabs.nth(1).evaluate(el=>getComputedStyle(el).color),'rgb(4, 17, 8)')
  assert.equal(await tabs.nth(1).evaluate(el=>getComputedStyle(el).outlineColor),focus)
  const areaLinks=page.getByRole('navigation',{name:'Fixture areas'}).getByRole('link')
  for(let index=0;index<await areaLinks.count();index++){await areaLinks.nth(index).click();assert.equal(new URL(page.url()).searchParams.get('membershipContext'),membership);assert.equal(await favoriteButton.getAttribute('aria-pressed'),'true');assert.equal(await compare.getAttribute('aria-pressed'),'true')}
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  assert.deepEqual(errors,[])
 }finally{await browser?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
})
