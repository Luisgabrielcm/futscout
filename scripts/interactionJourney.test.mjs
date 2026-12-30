import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {pathToFileURL} from 'node:url'
import {buildInteractionFixture} from './interactionBrowserFixture.mjs'
import fs from 'node:fs/promises'
const tooling=process.env.PROFILE_PLAYWRIGHT_MODULE
const fixture=tooling?buildInteractionFixture(pathToFileURL(tooling).href):null
const green='rgb(23, 107, 67)',gold='rgb(214, 181, 109)',focus='rgb(234, 215, 170)'
const protectedColors=JSON.parse(await fs.readFile(new URL('../tests/fixtures/design-system-computed-colors.json',import.meta.url),'utf8'))
const previousLayer=await fs.readFile(new URL('../tests/fixtures/design-system-previous-interactions.css',import.meta.url),'utf8')

for(const locale of ['pt','en'])for(const width of [320,768,1280])for(const membership of ['GAME','REAL'])test(`shared interactions ${locale}/${membership}/${width}px`,{timeout:60000},async()=>{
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
  const context=await browser.newContext({viewport:{width,height:1000},hasTouch:width===320,isMobile:width===320})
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
  assert.equal(await page.evaluate(()=>innerWidth),width,'The fixture must use the requested layout viewport, without an unwrapped table expanding it')
  const actualColors=await page.evaluate(selectors=>Object.fromEntries(selectors.map(selector=>[selector,Array.from(document.querySelectorAll(selector)).map(el=>{const s=getComputedStyle(el);return Object.fromEntries(['color','backgroundColor','borderTopColor','borderLeftColor','fill','stroke'].map(k=>[k,s[k]]))})])),Object.keys(protectedColors))
  // The approved interface selection palette is separate from sporting colours.
  const interfaceSelection='[aria-selected="true"]'
  const sportingOnly=values=>Object.fromEntries(Object.entries(values).filter(([key])=>key!==interfaceSelection))
  assert.deepEqual(sportingOnly(actualColors),sportingOnly(protectedColors),'Sporting colors must match the unchanged pre-change reference')
  assert.equal(actualColors[interfaceSelection][0].backgroundColor,green)
  assert.equal(actualColors[interfaceSelection][0].color,'rgb(241, 245, 243)')
  assert.deepEqual(await page.locator('.playerCardMetrics strong').evaluateAll(values=>values.map(el=>({color:getComputedStyle(el).color,size:getComputedStyle(el).fontSize}))),
   Array.from({length:4},()=>({color:'rgb(241, 245, 243)',size:'20px'})),'All four informational card values share one hierarchy')
  assert.equal(await page.locator('#metric-probe strong').evaluate(el=>getComputedStyle(el).color),'rgb(241, 245, 243)')
  assert.equal(await page.locator('#metric-probe [data-fill="full"]').first().evaluate(el=>getComputedStyle(el).color),'rgb(217, 188, 115)','Star colours stay independent of the budget')
  const geometry=await page.evaluate(previous=>{
   const measure=()=>Object.fromEntries(['[data-profile-card]','h1','.siteNav'].map(selector=>{const box=document.querySelector(selector)?.getBoundingClientRect();return[selector,box?{x:box.x,y:box.y,width:box.width,height:box.height}:null]}))
   // Production already had the 44px coarse-pointer minimum. Removing the
   // whole layer would compare against an inaccessible, pre-Production layout.
   for(const sheet of document.styleSheets){const index=Array.from(sheet.cssRules).findIndex(rule=>rule.name==='futscout-interactions');if(index<0)continue;const source=sheet.cssRules[index].cssText,withLayer=measure();sheet.deleteRule(index);sheet.insertRule(previous,index);const withoutLayer=measure();sheet.deleteRule(index);sheet.insertRule(source,index);return{withLayer,withoutLayer}}
   throw Error('CENTRAL_INTERACTION_LAYER_MISSING')
  },previousLayer)
  assert.deepEqual(geometry.withLayer,geometry.withoutLayer,'The interaction system must preserve normal card/navigation geometry')
  assert.equal(await favoriteButton.getAttribute('aria-pressed'),'false')
  const profileActions=page.locator('#profile-action-fixture .playerActionButtons')
  const actionGeometry=await profileActions.evaluate(e=>({columns:getComputedStyle(e).gridTemplateColumns.split(' ').length,controls:[...e.querySelectorAll(':scope > button,:scope > a,:scope > details > summary')].map(x=>{const b=x.getBoundingClientRect();return{width:b.width,height:b.height,wrap:getComputedStyle(x).whiteSpace,fits:x.scrollWidth<=x.clientWidth}})}))
  assert.equal(actionGeometry.columns,width<=600?2:4);assert.equal(actionGeometry.controls.length,4)
  for(const control of actionGeometry.controls){assert.equal(control.height,44);assert.equal(control.wrap,'nowrap');assert(control.fits);assert(Math.abs(control.width-actionGeometry.controls[0].width)<1)}
  assert.equal(await card.locator('a button, a a').count(),0)
  const original=page.url();await favoriteButton.click();assert.equal(page.url(),original);assert.equal(await favoriteButton.getAttribute('aria-pressed'),'true')
  assert.deepEqual(await favoriteButton.evaluate(el=>{const css=getComputedStyle(el);return{color:css.color,background:css.backgroundColor,border:css.borderTopColor}}),
   {color:'rgb(239, 100, 100)',background:'rgb(48, 22, 25)',border:'rgb(239, 100, 100)'},'Removing a saved favourite is a danger action, not a green selection')
  const compare=card.locator('.playerActionButtons > button').nth(1);await compare.click();assert.equal(page.url(),original);assert.equal(await compare.getAttribute('aria-pressed'),'true')
  const cardText=await card.locator('.playerActionButtons > button').evaluateAll(nodes=>nodes.map(e=>({text:e.textContent,width:e.clientWidth,scroll:e.scrollWidth})))
  assert(cardText.every(e=>e.scroll<=e.width),'Selected card actions must not paint text into their gaps: '+JSON.stringify(cardText))
  const lists=card.locator('.playerFavoriteLists > summary');await lists.click();assert.equal(page.url(),original)
  const list=card.getByRole('button',{name:locale==='pt'?'Adicionar a Fixture list':'Add to Fixture list',exact:true})
  const addedList=card.getByRole('button',{name:locale==='pt'?'Remover de Fixture list':'Remove from Fixture list',exact:true})
  await list.click();assert.equal(page.url(),original);assert.equal(await addedList.getAttribute('aria-pressed'),'true')
  assert((await addedList.innerText()).includes(locale==='pt'?'✓ Adicionado':'✓ Added'))
  await addedList.click();assert.equal(page.url(),original);assert.equal(await list.getAttribute('aria-pressed'),'false')
  await list.click();assert.equal(page.url(),original);assert.equal(await addedList.getAttribute('aria-pressed'),'true');await lists.click()
  const memberships=card.locator('.playerMembershipLists'),memberSummary=memberships.locator('summary')
  assert.equal(await memberSummary.innerText(),locale==='pt'?'Listas':'Lists')
  const closedBox=await card.boundingBox();await memberSummary.click()
  const membershipLink=memberships.getByRole('link',{name:'Fixture list',exact:true})
  assert.equal(new URL(await membershipLink.getAttribute('href'),origin).searchParams.get('list'),'fixture-list')
  assert.equal(await memberships.getByRole('link').count(),1)
  assert.equal((await card.boundingBox()).height,closedBox.height,'Membership popup must not resize the card')
  await page.keyboard.press('Escape');assert.equal(await memberships.getAttribute('open'),null)
  await memberSummary.click();await page.locator('h1').click();assert.equal(await memberships.getAttribute('open'),null)
  await lists.click();await addedList.click();assert.equal(await memberships.count(),0,'Last membership removal hides the current-lists control')
  await list.click();assert.equal(await memberships.count(),1);await lists.click()
  await page.evaluate(()=>{const key='futscout:workspace:v2',state=JSON.parse(localStorage.getItem(key));state.lists=[state.lists[0],...Array.from({length:13},(_,i)=>({id:'scroll-list-'+i,name:'Member list '+i,players:['fixture-a']})),{id:'not-member',name:'Excluded membership',players:[]}];localStorage.setItem(key,JSON.stringify(state));dispatchEvent(new StorageEvent('storage',{key}))})
  await memberSummary.click();const membershipPanel=memberships.locator('.playerMembershipPanel');assert.equal(await membershipPanel.getByRole('link').count(),14)
  assert(!(await membershipPanel.innerText()).includes('Excluded membership'))
  assert(await membershipPanel.evaluate(e=>e.scrollHeight>e.clientHeight&&getComputedStyle(e).overflowY==='auto'))
  assert.equal((await card.boundingBox()).height,closedBox.height);await page.keyboard.press('Escape')

  // Disabled controls must absorb the physical click instead of exposing the stretched link.
  await compare.evaluate(element=>{element.disabled=true});await compare.scrollIntoViewIfNeeded();const disabledBox=await compare.boundingBox();assert.ok(disabledBox)
  await page.mouse.click(disabledBox.x+disabledBox.width/2,disabledBox.y+disabledBox.height/2);assert.equal(page.url(),original)
  assert.equal(await compare.evaluate(el=>getComputedStyle(el).cursor),'not-allowed');assert.equal(await compare.evaluate(el=>getComputedStyle(el).boxShadow),'none')
  await compare.evaluate(element=>{element.disabled=false})

  await page.mouse.move(0,0);await page.waitForTimeout(200)
  const before=await card.boundingBox(),borderBefore=await card.evaluate(el=>getComputedStyle(el).borderTopColor);assert.ok(before)
  if(width!==320){await card.hover({position:{x:before.width/2,y:before.height-6}});await page.waitForFunction(()=>getComputedStyle(document.querySelector('[data-profile-card]')).translate==='0px -2px');const after=await card.boundingBox();assert.deepEqual([after.x,after.width,after.height],[before.x,before.width,before.height]);assert.equal(after.y,before.y-2);assert.equal(await card.evaluate(el=>getComputedStyle(el).borderTopColor),borderBefore);assert.equal(await card.locator('[data-profile-card-link]').evaluate(el=>getComputedStyle(el).boxShadow),'none')}
  const position=card.locator('a.playerPosition').first(),positionColor=await position.evaluate(el=>getComputedStyle(el).color)
  await position.hover();assert.equal(await position.evaluate(el=>getComputedStyle(el).color),positionColor)
  if(width!==320){await favoriteButton.hover();await page.waitForTimeout(200);assert.equal(await card.evaluate(el=>getComputedStyle(el).translate),'none','Only the internal action may lift');assert.equal(await favoriteButton.evaluate(el=>getComputedStyle(el).translate),'0px -2px');const tactical=page.locator('[data-tactical-pitch] button').first();await tactical.hover();assert.equal(await tactical.evaluate(el=>getComputedStyle(el).translate),'none')}

  // A late route stylesheet cannot restore underline/cursor/focus conflicts.
  await page.addStyleTag({content:'a, a span, button:hover {text-decoration:underline!important;cursor:crosshair!important} a:focus-visible, button:focus-visible {outline:0!important}'})
  assert.equal(await position.evaluate(el=>getComputedStyle(el).cursor),'pointer')
  assert.equal(await position.evaluate(el=>getComputedStyle(el).textDecorationLine),'none')
  const probe=page.locator('#state-probe');await probe.scrollIntoViewIfNeeded();await page.keyboard.press('Tab');await probe.focus()
  assert.equal(await probe.evaluate(el=>el.matches(':focus-visible')),true)
  assert.equal(await probe.evaluate(el=>getComputedStyle(el).outlineColor),focus)
  assert.equal(await probe.evaluate(el=>getComputedStyle(el).outlineWidth),'2px')
  if(width!==320){const border=await probe.evaluate(el=>getComputedStyle(el).borderTopColor);await probe.hover();await page.waitForFunction(()=>getComputedStyle(document.querySelector('#state-probe')).translate==='0px -2px');assert.equal(await probe.evaluate(el=>getComputedStyle(el).borderTopColor),border)}
  const box=await probe.boundingBox();assert.ok(box);assert(box.height>=44)
  if(width===320){await probe.evaluate(el=>el.scrollIntoView({block:'center',inline:'center',behavior:'instant'}));await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));const target=await probe.boundingBox();assert.ok(target);const hit=await page.evaluate(box=>({id:document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)?.id,html:document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)?.outerHTML.slice(0,400),target:box,rect:document.querySelector('#state-probe').getBoundingClientRect().toJSON(),scrollY,scale:visualViewport.scale,offset:visualViewport.offsetTop,screen:[innerWidth,innerHeight]}),target);assert.equal(hit.id,'state-probe',JSON.stringify(hit));await page.touchscreen.tap(target.x+target.width/2,target.y+target.height/2);assert.equal(await probe.textContent(),'Action 1');assert.equal(await probe.evaluate(el=>getComputedStyle(el).webkitTapHighlightColor),'rgba(214, 181, 109, 0.18)');assert.equal(await probe.evaluate(el=>getComputedStyle(el).translate),'none')}
  else{await page.mouse.down();await page.waitForFunction(color=>getComputedStyle(document.querySelector('#state-probe')).borderTopColor===color,gold);await page.mouse.up()}
  const staticMetric=page.locator('#static-probe .playerHeaderStat'),rest=await staticMetric.evaluate(el=>({cursor:getComputedStyle(el).cursor,transform:getComputedStyle(el).transform,border:getComputedStyle(el).borderTopColor}))
  await staticMetric.hover();assert.deepEqual(await staticMetric.evaluate(el=>({cursor:getComputedStyle(el).cursor,transform:getComputedStyle(el).transform,border:getComputedStyle(el).borderTopColor})),rest);assert.notEqual(rest.cursor,'pointer')
  await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await probe.evaluate(el=>getComputedStyle(el).transitionDuration),'0s');await card.hover({position:{x:5,y:5}});assert.equal(await card.evaluate(el=>getComputedStyle(el).translate),'none');await page.emulateMedia({forcedColors:'active'});await page.keyboard.press('Tab');await probe.focus();assert.equal(await probe.evaluate(el=>getComputedStyle(el).outlineStyle),'solid');await page.emulateMedia({forcedColors:'none',reducedMotion:'no-preference'})

  // All empty card surface continues to open only the profile, in its original context.
  await card.scrollIntoViewIfNeeded();const surface=await card.boundingBox(),point={x:surface.x+surface.width/2,y:surface.y+surface.height-6}
  const target=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('a')?.getAttribute('href'),point)
  assert.ok(target&&new URL(target,origin).pathname.includes('/jogadores/fixture-a'),'The empty card hit target must be its actual stretched profile link')
  await Promise.all([page.waitForURL(url=>url.pathname.includes('/jogadores/fixture-a')),page.mouse.click(point.x,point.y)])
  assert.ok(new URL(page.url()).pathname.includes('/jogadores/fixture-a'))
  assert.equal(new URL(page.url()).pathname.endsWith('/vida-real'),membership==='REAL')
  // The empty space between independent actions must still open the profile.
  const buttons=card.locator('.playerActionButtons > button');await buttons.first().scrollIntoViewIfNeeded()
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  const one=await buttons.nth(0).boundingBox(),two=await buttons.nth(1).boundingBox()
  assert.ok(one&&two)
  // At 320px the original flex-wrap can place Portuguese actions on separate
  // rows depending on the OS font. Test the real gap without forcing a layout.
  const stacked=two.y>=one.y+one.height,gap=stacked
   ? {x:(Math.max(one.x,two.x)+Math.min(one.x+one.width,two.x+two.width))/2,y:(one.y+one.height+two.y)/2}
   : {x:(one.x+one.width+two.x)/2,y:one.y+one.height/2}
  assert(stacked?two.y>one.y+one.height:two.x>one.x+one.width,'Actions must have a genuine empty gap')
  await page.evaluate(href=>{history.pushState(null,'',href);dispatchEvent(new PopStateEvent('popstate'))},original)
  const gapTarget=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('a')?.getAttribute('href'),gap)
  assert(gap.y>=0&&gap.y<1000,'The physical click must be inside the actual viewport')
  assert.ok(gapTarget&&new URL(gapTarget,origin).pathname.includes('/jogadores/fixture-a'),'The action gap must remain the stretched profile link: '+JSON.stringify(await page.evaluate(({x,y})=>({x,y,hit:document.elementFromPoint(x,y)?.outerHTML.slice(0,350)}),gap)))
  await Promise.all([page.waitForURL(url=>url.pathname.includes('/jogadores/fixture-a')),page.mouse.click(gap.x,gap.y)])
  assert.ok(new URL(page.url()).pathname.includes('/jogadores/fixture-a'),'Action wrapper gaps must not intercept the profile')
  await page.evaluate(href=>{history.pushState(null,'',href);dispatchEvent(new PopStateEvent('popstate'))},original)
  await card.scrollIntoViewIfNeeded();const borderBox=await card.boundingBox();assert.ok(borderBox);await page.mouse.click(borderBox.x+borderBox.width/2,borderBox.y+borderBox.height-.5)
  assert.ok(new URL(page.url()).pathname.includes('/jogadores/fixture-a'),'The card border must also open the profile')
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
  assert.equal(await tabs.nth(1).evaluate(el=>getComputedStyle(el).color),'rgb(241, 245, 243)')
  assert.equal(await tabs.nth(1).evaluate(el=>getComputedStyle(el).outlineColor),focus)
  const areaLinks=page.getByRole('navigation',{name:'Fixture areas'}).getByRole('link')
  for(let index=0;index<await areaLinks.count();index++){await areaLinks.nth(index).click();assert.equal(new URL(page.url()).searchParams.get('membershipContext'),membership);assert.equal(await favoriteButton.getAttribute('aria-pressed'),'true');assert.equal(await compare.getAttribute('aria-pressed'),'true')}
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  assert.deepEqual(errors,[])
 }finally{await browser?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
})
