// Local worker; preparation only. No Prisma, catalogue writer, migrations or deployment.
import fs from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {runWeeklyRosterCheck,type WeeklyConfig} from '../services/eaWeeklyRosterWorker'
import type {NativeTable} from '../lib/eaWeeklyCatalog'
import {unwrapOfficialSquad} from './readOfficialSquad.mjs'
import {prepareNativeLifecycle} from '../services/catalogLifecyclePreparation'
type Config=WeeklyConfig&{readerModule:string;readerModuleSha256:string;metadataFile:string;metadataSha256:string;playerNamesFile:string;lifecycleStorageDir?:string}
type Parsed={metadataComplete:boolean;warnings:unknown[];databases:{tables:{name:string;metadataComplete:boolean;validRecords:number;records:Record<string,string|number|null>[]}[]}[]}
const digest=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex')
async function main(){
 const [file,mode,...extra]=process.argv.slice(2)
 if(!file||!['--manual','--scheduled'].includes(mode)||extra.length)throw Error('USAGE: runEaWeeklyCatalog.mts CONFIG --manual|--scheduled')
 const config=JSON.parse(await fs.readFile(file,'utf8')) as Config
 for(const key of ['storageDir','baselineFile','catalogueFile','readerModule','metadataFile','playerNamesFile'] as const)config[key]=path.resolve(path.dirname(path.resolve(file)),config[key])
 if(digest(await fs.readFile(config.readerModule))!==config.readerModuleSha256||digest(await fs.readFile(config.metadataFile))!==config.metadataSha256)throw Error('EA_WEEKLY_EXISTING_READER_BINDING_CHANGED')
 const decode=async(bytes:Buffer,ref:{version:string;schemaHash:string})=>{
  const reader=await import(pathToFileURL(config.readerModule).href) as {parseEaFile:(b:Buffer,o:object)=>Parsed}
  const metadata=JSON.parse(await fs.readFile(config.metadataFile,'utf8'))
  const parsed=reader.parseEaFile(unwrapOfficialSquad(bytes),{metadata,tables:['players','teams','leagues','teamplayerlinks','leagueteamlinks','playerloans','dcplayernames']})
  const tables=parsed.databases.flatMap(d=>d.tables)
  if(!parsed.metadataComplete||parsed.warnings.length||tables.some(t=>!t.metadataComplete||t.validRecords!==t.records.length))throw Error('EA_WEEKLY_NATIVE_PARSE_INCOMPLETE')
  const players=tables.find(t=>t.name==='players');if(!players)throw Error('EA_WEEKLY_PLAYERS_REQUIRED')
  const result:NativeTable[]=tables.map(t=>({name:t.name,records:t.records}))
  result.push({name:'playernames',records:JSON.parse(await fs.readFile(config.playerNamesFile,'utf8'))})
  return{version:ref.version,schemaHash:ref.schemaHash,expectedPlayers:players.validRecords,complete:true,tables:result}
 }
 const result=await runWeeklyRosterCheck(config,decode,{manual:mode==='--manual'})
 // Opt-in local durable lifecycle: no database writes or activation of existing jobs.
 const lifecycle=config.lifecycleStorageDir&&result.status==='PREPARED_NOT_PUBLISHED'&&'version'in result?await prepareNativeLifecycle(
  path.resolve(path.dirname(path.resolve(file)),config.lifecycleStorageDir),config.baselineFile,
  path.join(config.storageDir,String(result.version),'input.json'),config.catalogueFile,new Date().toISOString()):null
 console.log(JSON.stringify({...result,lifecycle}))
}
main().catch(e=>{console.error(e instanceof Error?e.message:'EA_WEEKLY_PREPARATION_FAILED');process.exitCode=1})
