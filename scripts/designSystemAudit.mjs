import fs from 'node:fs/promises'
import path from 'node:path'
import postcss from 'postcss'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'

// Conservative boundaries: these colors encode facts, tiers or functional states.
export const protectedColorSelector=/(?:profileScore|profileRatingScale|tier(?:Elite|Good|Limited|Weak)|[Pp]osition|playStyle|fcIq|gameRole|gameAttribute|attribute(?:Value|Overall|Bar|Label|Name)|playerHeaderStat|playerCardMetrics|clubCardRating|clubRating|comparison(?:Higher|Radar|StatBar)|real(?:Tackles|Stat(?:istic)?(?:Best|Bar|Value))|[Rr]ating|rankValue|[Oo]verall|[Pp]otential|[Tt]rait|[Pp]itch|[Ff]ormation|data-zone|zoneLegend|fixtureStatus|\bcurrent\b|(?:aria|data)-(?:selected|pressed|active)|aria-current|\.active\b|:disabled|aria-disabled|[Ee]rror|[Ww]arning|[Dd]anger|[Ss]uccess|[Pp]ositive|[Nn]egative)/
export const protectedColorFile=/(?:TacticalPitch|SquadRating|ClubStars)\.module\.css$/
export const protectedSemanticAlias=/(?:\.score\b|\.roles\b|\.applied\b|squad(?:SlotButton|EmptySlot|Mismatch|RoleBadge|Metrics|PanelStats)|careerMetricGrid|statCard|catalogActiveFilters)/
export async function designInventory(root){
 const files=[]
 async function walk(dir){for(const entry of await fs.readdir(dir,{withFileTypes:true})){if(entry.name==='generated')continue;const full=path.join(dir,entry.name);if(entry.isDirectory())await walk(full);else if(/\.(css|tsx)$/.test(entry.name))files.push(full)}}
 await walk(path.join(root,'app'))
 const colors=[],protectedDeclarations=[],tokens={}
 for(const file of files.filter(f=>f.endsWith('.css'))){const name=path.relative(root,file).replaceAll('\\','/');postcss.parse(await fs.readFile(file,'utf8')).walkDecls(decl=>{
  if(!/(?:color|background|fill|stroke|shadow|outline|border)/i.test(decl.prop)&&!decl.prop.startsWith('--'))return
  const selector=decl.parent.selector??'',value=decl.value
  const protectedColor=protectedColorFile.test(name)||protectedColorSelector.test(selector)||protectedSemanticAlias.test(selector)||decl.prop.startsWith('--zone')
  const row={file:name,selector,property:decl.prop,value,protected:protectedColor,line:decl.source.start.line}
  colors.push(row);if(protectedColor)protectedDeclarations.push({file:name,selector,property:decl.prop,value})
  if(selector===':root'&&decl.prop.startsWith('--'))tokens[decl.prop]=value
 })}
 const inline=files.filter(f=>f.endsWith('.tsx'));const inlineColors=[]
 for(const file of inline){const text=await fs.readFile(file,'utf8');for(const match of text.matchAll(/(?:color|background|fill|stroke)\s*[:=]\s*["'`][^\n]{0,160}/g))inlineColors.push({file:path.relative(root,file).replaceAll('\\','/'),expression:match[0]})}
 return{cssFiles:files.length-inline.length,tsxFiles:inline.length,colors,protectedDeclarations,tokens,inlineColors,protectedDigest:createHash('sha256').update(JSON.stringify(protectedDeclarations)).digest('hex')}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))designInventory(path.resolve(import.meta.dirname,'..')).then(r=>console.log(JSON.stringify(r,null,2)))
