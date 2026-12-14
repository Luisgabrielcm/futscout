// CI-only baseline, same fixture/harness/instrumentation/host as the candidate.
// Never reads credentials or accepts a database URL. Control is public Git code.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdtemp, copyFile, mkdir, symlink, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const root=process.cwd(),sha='468d99463cfab3dfdfcae2ee682d393b77ed765c'
assert.equal(process.env.CI,'true','Paired worktree is created only in disposable CI')
execFileSync('git',['cat-file','-e',sha+'^{commit}'],{cwd:root})
const parent=await mkdtemp(join(tmpdir(),'pr75-paired-control-')),checkout=join(parent,'app')
execFileSync('git',['worktree','add','--detach',checkout,sha],{cwd:root,stdio:'inherit'})
try{
 await symlink(join(root,'node_modules'),join(checkout,'node_modules'),'dir')
 await mkdir(join(checkout,'app/generated'),{recursive:true})
 await symlink(join(root,'app/generated/prisma'),join(checkout,'app/generated/prisma'),'dir')
 for(const file of ['sessionAppRehearsal.mjs','sessionRuntimeMetrics.mjs'])
   await copyFile(join(root,'scripts',file),join(checkout,'scripts',file))
 const env={...process.env,SESSION_PLAYWRIGHT_MODULE:'',SESSION_LONG_JOURNEYS:'0',SESSION_CONNECTION_FAULTS:'0'}
 const child=spawn(process.execPath,['scripts/sessionAppRehearsal.mjs'],{cwd:checkout,env,stdio:'inherit'})
 const status=await new Promise((yes,no)=>{child.once('error',no);child.once('exit',yes)})
 const output=join(root,'audit/output/session-paired-control');await mkdir(output,{recursive:true})
 for(const file of ['report.json','runtime-metrics.ndjson','process.log'])
   await copyFile(join(checkout,'audit/output/session-app-rehearsal',file),join(output,file))
 const report=JSON.parse(await readFile(join(output,'report.json'),'utf8'))
 assert.equal(report.sourceSha,sha);assert.equal(report.fixture.players,24612)
 await writeFile(join(output,'comparison-method.json'),JSON.stringify({control:sha,candidate:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),
   method:'Sequential control then candidate on same runner; equal 24,612-row fixture, SQL collection and observer; process restarts are not cold PostgreSQL caches; seven warm samples, no load claim',
   harnessOnlyChanges:['sessionAppRehearsal.mjs','sessionRuntimeMetrics.mjs'],controlBrowser:false},null,2))
 assert.equal(status,0)
}finally{
 // Removes only the detached disposable checkout we just created. No shared
 // branch, user checkout or original working tree is reset or cleaned.
 assert.ok(checkout.startsWith(join(tmpdir(),'pr75-paired-control-')))
 execFileSync('git',['worktree','remove','--force',checkout],{cwd:root,stdio:'inherit'})
}
