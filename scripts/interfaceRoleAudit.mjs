import fs from 'node:fs/promises'
import path from 'node:path'
import ts from 'typescript'
import {createHash} from 'node:crypto'
import {designInventory} from './designSystemAudit.mjs'

/** Source inventory, not a claim that every route/entity has been browser-tested. */
export async function interfaceRoleAudit(root) {
 const files=[]
 async function walk(dir){for(const e of await fs.readdir(dir,{withFileTypes:true})){if(e.name==='generated')continue;const f=path.join(dir,e.name);if(e.isDirectory())await walk(f);else if(f.endsWith('.tsx'))files.push(f)}}
 await walk(path.join(root,'app'))
 const routes=[],components=[],legacyControls=[],inlineColors=[]
 for(const file of files.sort()){
  const name=path.relative(root,file).replaceAll('\\','/'),source=await fs.readFile(file,'utf8')
  if(/\/page\.tsx$/.test(name)&&!/^app\/(?:admin|api)\//.test(name)&&!name.includes('/preview/'))routes.push(name)
  if(name.startsWith('app/components/'))components.push(name)
  const ast=ts.createSourceFile(name,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX)
  function visit(node){
   if(ts.isJsxOpeningElement(node)||ts.isJsxSelfClosingElement(node)){
    const tag=node.tagName.getText(ast)
    if(tag==='button'&&!/\b(?:dsButton|data-ui-variant|buttonClass)\b/.test(node.getText(ast))){
     const normalized=node.getText(ast).replace(/\s+/g,' ')
     legacyControls.push({file:name,hash:createHash('sha256').update(normalized).digest('hex')})
    }
   }
   ts.forEachChild(node,visit)
  }
  visit(ast)
  for(const m of source.matchAll(/(?:color|background(?:Color)?)\s*:\s*['"](#[a-f\d]{3,8})['"]/gi))inlineColors.push({file:name,color:m[1].toUpperCase()})
 }
 const inventory=await designInventory(root)
 const rawUiColors=inventory.colors.filter(r=>!r.protected&&r.file!=='app/design-system.css'&&/(?:#[a-f\d]{3,8}\b|rgba?\(|hsla?\()/i.test(r.value))
  // Diagnostic CSS representation only. Deployment attestations always hash raw bytes.
  .map(({file,selector,property,value})=>({file,selector:selector.replace(/\r\n/g,'\n'),property,value:value.replace(/\r\n/g,'\n')}))
 return{routes,components,legacyControls,inlineColors,rawUiColors}
}
