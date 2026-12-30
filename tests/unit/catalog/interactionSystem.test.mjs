import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import postcss from 'postcss'
import {auditInteractions} from '../../../scripts/interactionAudit.mjs'
import {publicFixtureCss} from '../../../scripts/publicFixtureCss.mjs'
const root=path.resolve(import.meta.dirname,'../../..')

test('all UI components keep semantic actions and a single hover policy',async()=>{
 const report=await auditInteractions(root)
 assert(report.tsxFiles>100);assert(report.interactiveElements>300)
 assert.deepEqual(report.nonSemanticClicks,[])
 assert.deepEqual(report.keyboardGaps,[])
 assert.deepEqual(report.localInteractionUtilities,[])
 assert.deepEqual(report.localHoverRules,[])
})
test('browser fixtures include the real global interaction layer before component rules',async()=>{
 const css=await publicFixtureCss(root),global=await fs.readFile(path.join(root,'app/globals.css'),'utf8')
 assert.equal(global.startsWith('@import "./interactions.css";'),true,'The shared interaction layer must be imported first')
 assert.equal(css.match(/@layer futscout-interactions/g)?.length,1)
 assert(css.indexOf('@layer futscout-interactions')<css.indexOf('.officialLineupPanel'))
 assert(!css.includes('@import "./interactions.css"'))
})
test('central states never change geometry, create click-through or depend on JS',async()=>{
 const source=await fs.readFile(path.join(root,'app/interactions.css'),'utf8'),css=postcss.parse(source),hovers=[]
 css.walkDecls(declaration=>{
  assert(!['width','height','padding','margin','position','z-index','transform','pointer-events'].includes(declaration.prop),'Unsafe interaction declaration: '+declaration.prop)
 })
 css.walkRules(rule=>{if(rule.selector==='&:hover'){
  hovers.push(rule)
  let node=rule.parent,guarded=false
  while(node){if(node.type==='atrule'&&node.name==='media'&&node.params.includes('hover: hover')&&node.params.includes('pointer: fine'))guarded=true;node=node.parent}
  assert(guarded,'Hover must be restricted to a precise pointer')
 }})
 assert.equal(hovers.length,2)
 assert.match(source,/:focus-visible/);assert.match(source,/prefers-reduced-motion/);assert.match(source,/forced-colors/)
})
