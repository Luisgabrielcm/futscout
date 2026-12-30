import fs from 'node:fs/promises'
import path from 'node:path'

/** Exercise the same local CSS imports as the app, without loading vendor tooling. */
export async function publicFixtureCss(root){
 const app=path.resolve(root,'app'),seen=new Set()
 async function expand(file){
  const relative=path.relative(app,file)
  if(relative.startsWith('..')||path.isAbsolute(relative)||seen.has(file))throw Error('FIXTURE_CSS_IMPORT_SCOPE')
  seen.add(file)
  let source=await fs.readFile(file,'utf8')
  for(const match of [...source.matchAll(/@import\s+["'](\.[^"']+)["']\s*;/g)])source=source.replace(match[0],await expand(path.resolve(path.dirname(file),match[1])))
  return source.replace(/^@(?:import|source)[^;]+;/gm,'')
 }
 return expand(path.join(app,'globals.css'))
}
