import test from'node:test'
import assert from'node:assert/strict'
import fs from'node:fs/promises'
import path from'node:path'
import postcss from'postcss'
import{designInventory,protectedColorSelector,protectedColorFile,protectedSemanticAlias}from'../../../scripts/designSystemAudit.mjs'
const root=path.resolve(import.meta.dirname,'../../..')
test('the identity palette cannot recolor sporting data or functional state definitions',async()=>{
 const baseline=JSON.parse(await fs.readFile(path.join(root,'tests/fixtures/design-system-colors.json'),'utf8')),current=await designInventory(root)
 const normalize=s=>s.replace(/\s+/g,' ').trim(),expectedGroups=new Map(),actualGroups=new Map()
 for(const expected of baseline.protectedDeclarations)for(const selector of postcss.list.comma(expected.selector).filter(s=>protectedColorFile.test(expected.file)||protectedColorSelector.test(s)||protectedSemanticAlias.test(s)||expected.property.startsWith('--zone'))){
  // A section title called Positions is presentation; the position badges are protected.
  const value=selector==='.playerPositionsHeader h2'&&expected.property==='color'?'var(--ds-section)':expected.value,key=JSON.stringify([expected.file,normalize(selector),expected.property])
  if(!expectedGroups.has(key))expectedGroups.set(key,[]);expectedGroups.get(key).push(value.replace(/\r\n/g,'\n'))
 }
 for(const actual of current.colors)for(const selector of postcss.list.comma(actual.selector)){const key=JSON.stringify([actual.file,normalize(selector),actual.property]);if(!expectedGroups.has(key))continue;if(!actualGroups.has(key))actualGroups.set(key,[]);actualGroups.get(key).push(actual.value.replace(/\r\n/g,'\n'))}
 for(const[key,values]of expectedGroups)assert.deepEqual(actualGroups.get(key),values,'Protected cascade/occurrence changed: '+key)
 for(const[key,value]of Object.entries(baseline.legacyTokens))assert.equal(current.tokens[key],value,'Legacy sporting token changed: '+key)
})
test('all seven semantic palette colors meet AA on the existing dark surfaces',async()=>{
 const source=await fs.readFile(path.join(root,'app/design-system.css'),'utf8'),colors={};postcss.parse(source).walkDecls(d=>{if(d.prop.startsWith('--ds-'))colors[d.prop]=d.value})
 const expected={'--ds-heading':'#F5F3ED','--ds-section':'#E2C68F','--ds-subtitle':'#B7C9BF','--ds-text':'#D3DAD5','--ds-muted':'#A0AEA5','--ds-link':'#86D6A4','--ds-action':'#39B968'}
 const luminance=hex=>{const rgb=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return rgb.reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0)},contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
 for(const[key,value]of Object.entries(expected)){assert.equal(colors[key],value);for(const bg of['#050807','#0b100e','#111713'])assert(contrast(value,bg)>=4.5,key+' contrast on '+bg)}
 assert(contrast(colors['--ds-action'],'#041108')>=4.5,'Primary action text contrast')
})
test('presentation tokens and interaction styles never add layout or animation dependencies',async()=>{
 const source=await fs.readFile(path.join(root,'app/design-system.css'),'utf8'),css=postcss.parse(source)
 css.walkDecls(d=>assert(!/^(?:font|width|height|padding|margin|display|position|gap|grid|flex)/.test(d.prop),'Presentation changed geometry: '+d.prop))
 const interactions=postcss.parse(await fs.readFile(path.join(root,'app/interactions.css'),'utf8'))
 interactions.walkRules(rule=>{if(rule.selector.includes(':hover'))rule.walkDecls(d=>assert(!/^(?:border|outline)/.test(d.prop)||d.value==='none','Hover cannot introduce a bright border'))})
 assert.match(interactions.toString(),/prefers-reduced-motion/);assert.match(interactions.toString(),/hover: hover/);assert.match(interactions.toString(),/pointer: fine/)
})
