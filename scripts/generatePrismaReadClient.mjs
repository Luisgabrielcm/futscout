import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createRequire} from 'node:module'

// Derive models from the authoritative schema on every install. Putting a
// relationJoins generator in that same schema changes the compiler defaults of
// the primary client too, even if its own previewFeatures is empty. Keep that
// schema and all writer clients unchanged; generate this opt-in reader separately.
const root=process.cwd(),schema=fs.readFileSync(path.join(root,'prisma/schema.prisma'),'utf8')
const blocks=[...schema.matchAll(/generator\s+client\s*\{[^}]*\}/g)]
assert.equal(blocks.length,1,'AUTHORITATIVE_CLIENT_GENERATOR_REQUIRED')
const output=path.join(root,'app/generated/prismaJoined').replaceAll('\\','/')
const generated=schema.replace(blocks[0][0],`generator client {\n provider = "prisma-client"\n output = ${JSON.stringify(output)}\n previewFeatures = ["relationJoins"]\n}`)
const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'futscout-prisma-read-'))
const filename=path.join(scratch,'schema.prisma')
try {
  fs.writeFileSync(filename,generated,{flag:'wx'})
  const cli=createRequire(import.meta.url).resolve('prisma/build/index.js')
  execFileSync(process.execPath,[cli,'generate','--schema',filename,'--config',path.join(root,'prisma.config.ts')],{stdio:'inherit',windowsHide:true,cwd:root})
} finally {
  if(fs.existsSync(filename))fs.unlinkSync(filename)
  fs.rmdirSync(scratch)
}
