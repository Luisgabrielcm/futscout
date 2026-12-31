import fs from 'node:fs'
import path from 'node:path'
import {spawn,execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
if(process.argv.length!==2)throw Error('ISOLATED_BUILD_ACCEPTS_NO_OVERRIDES')
function sourceDigest(){const paths=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{encoding:'utf8',windowsHide:true}).split('\0').filter(Boolean).sort(),rows=paths.map(file=>[file,createHash('sha256').update(fs.readFileSync(file)).digest('hex')]);return createHash('sha256').update(JSON.stringify(rows)).digest('hex')}
const before=sourceDigest(),startedAt=new Date(),base=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',windowsHide:true}).trim()
const env={NODE_ENV:'production',NEXT_TELEMETRY_DISABLED:'1',NODE_OPTIONS:'--max-old-space-size=2048',FUTSCOUT_ISOLATED_BUILD_NO_WEBPACK_CACHE:'1',SITE_URL:'https://futscout.invalid',DATABASE_URL:'postgresql://build_disabled:build_disabled@127.0.0.1:9/futscout_build_disabled?connect_timeout=1',DIRECT_URL:'postgresql://build_disabled:build_disabled@127.0.0.1:9/futscout_build_disabled?connect_timeout=1',API_FOOTBALL_KEY:'',ACCOUNTS_ENABLED:'0',NEXT_PUBLIC_ACCOUNTS_ENABLED:'1',ACCOUNT_ANALYTICS_ENABLED:'0',NEXT_PUBLIC_ACCOUNT_ANALYTICS_ENABLED:'1'}
for(const key of ['SystemRoot','WINDIR','TEMP','TMP','USERPROFILE','APPDATA','LOCALAPPDATA'])if(process.env[key])env[key]=process.env[key]
env.Path=path.dirname(process.execPath)+path.delimiter+(process.env.Path??process.env.PATH??'')
const log=fs.createWriteStream('../accounts-isolated-build.log'),child=spawn(process.execPath,[createRequire(import.meta.url).resolve('next/dist/bin/next'),'build','--webpack'],{cwd:process.cwd(),env,windowsHide:true,stdio:['ignore','pipe','pipe']})
for(const stream of [child.stdout,child.stderr])stream.on('data',chunk=>{log.write(chunk);process.stdout.write(chunk)})
child.on('error',error=>{console.error({class:error.name,code:error.code});process.exitCode=1;log.end()})
child.on('exit',code=>{const after=sourceDigest(),stable=before===after,receipt={startedAt,completedAt:new Date(),base,sourceHash:before,afterHash:after,stable,exitCode:code,production:false};fs.writeFileSync('../accounts-build-receipt.json',JSON.stringify(receipt,null,2));console.log({isolatedBuildExit:code,stable,production:false});process.exitCode=code===0&&stable?0:1;log.end()})
