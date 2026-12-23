import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import {execFileSync} from 'node:child_process'
const output=path.resolve(process.argv[2]??'audit/output/club-renewal-runtime.mjs')
assert(output.endsWith('.mjs'))
const entry="export {collectClubRenewal} from './services/clubRenewalCollector'\nexport {competitionHash,competitionCanonical} from './lib/clubCompetitionIntegrity'\nexport {clubCompetitionSyncDue} from './lib/clubCompetitionSync'\n"
createRequire(import.meta.url)('esbuild').buildSync({stdin:{contents:entry,resolveDir:process.cwd(),sourcefile:'club-renewal-runtime-entry.ts',loader:'ts'},bundle:true,platform:'node',format:'esm',packages:'external',outfile:output,logLevel:'silent'})
const bytes=fs.readFileSync(output)
assert(!/@prisma|PrismaClient|INSERT INTO|DELETE FROM/.test(bytes.toString()),'COLLECTOR_MUST_REMAIN_PURE')
const result={version:1,applicationCommit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),bundleSha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length,entryPoints:['services/clubRenewalCollector.ts','lib/clubCompetitionIntegrity.ts','lib/clubCompetitionSync.ts'],containsDatabaseWriter:false}
fs.writeFileSync(output.replace(/\.mjs$/,'.provenance.json'),JSON.stringify(result,null,2)+'\n')
console.log(result)
