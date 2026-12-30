import fs from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import ts from 'typescript'
import postcss from 'postcss'

const nativeActions=new Set(['a','button','input','select','summary','label'])
const roles=new Set(['button','link','option','tab','menuitem','menuitemcheckbox','menuitemradio','checkbox','radio','switch','slider','combobox'])
export async function auditInteractions(root=path.resolve(import.meta.dirname,'..')){
 const files=[]
 async function walk(dir){for(const item of await fs.readdir(dir,{withFileTypes:true})){if(item.isDirectory())await walk(path.join(dir,item.name));else if(/\.(tsx|css)$/.test(item.name))files.push(path.join(dir,item.name))}}
 await walk(path.join(root,'app'))
 const report={files:files.length,tsxFiles:0,cssFiles:0,interactiveElements:0,byTag:{},clickHandlers:0,nonSemanticClicks:[],keyboardGaps:[],localHoverRules:[],localInteractionUtilities:[]}
 for(const file of files){const source=await fs.readFile(file,'utf8'),name=path.relative(root,file).replaceAll('\\','/')
  if(file.endsWith('.css')){report.cssFiles++;postcss.parse(source).walkRules(rule=>{if(rule.selector.includes(':hover')&&name!=='app/interactions.css')report.localHoverRules.push({file:name,line:rule.source.start.line,selector:rule.selector,properties:rule.nodes.filter(node=>node.type==='decl').map(node=>node.prop)})});continue}
  report.tsxFiles++
  const tree=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX)
  function visit(node){if(ts.isJsxOpeningElement(node)||ts.isJsxSelfClosingElement(node)){
    const tag=node.tagName.getText(tree),attrs=new Map(node.attributes.properties.filter(ts.isJsxAttribute).map(attr=>[attr.name.getText(tree),attr.initializer?.getText(tree)??'true'])),role=(attrs.get('role')??'').replaceAll('"','').replaceAll("'",'')
    if(nativeActions.has(tag)||tag==='Link'||roles.has(role)){report.interactiveElements++;report.byTag[tag]=(report.byTag[tag]??0)+1}
    if(/\bhover:/.test(attrs.get('className')??''))report.localInteractionUtilities.push({file:name,line:tree.getLineAndCharacterOfPosition(node.getStart(tree)).line+1,tag})
    if(attrs.has('onClick')){report.clickHandlers++;const expression=attrs.get('onClick')
      const boundaryOnly=/^\{\s*\w+\s*=>\s*\w+\.stopPropagation\(\)\s*\}$/.test(expression)
      if(/^[a-z]/.test(tag)&&!nativeActions.has(tag)&&!roles.has(role)&&!boundaryOnly)report.nonSemanticClicks.push({file:name,line:tree.getLineAndCharacterOfPosition(node.getStart(tree)).line+1,tag,role:role||null})
      if(/^[a-z]/.test(tag)&&!nativeActions.has(tag)&&['button','link','checkbox','radio','switch','slider','combobox'].includes(role)&&(!attrs.has('tabIndex')||!attrs.has('onKeyDown')))report.keyboardGaps.push({file:name,line:tree.getLineAndCharacterOfPosition(node.getStart(tree)).line+1,tag,role})
    }
   }ts.forEachChild(node,visit)}
  visit(tree)
 }
 return report
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))auditInteractions().then(report=>console.log(JSON.stringify(report,null,2))).catch(error=>{console.error(error.message);process.exitCode=1})
