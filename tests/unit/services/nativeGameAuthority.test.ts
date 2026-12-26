import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { selectedEaPlayer, validGameBirthDate } from '../../../lib/selectedEaCatalog.server'
import { nativeProfile } from '../../../lib/nativeFc27Profile.server'

test('the native presentation keeps the canonical EA and internal profile binding', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ea-game-authority-'))
  const file = path.join(root, 'selection.json')
  const originalFile = process.env.FUTSCOUT_EA_CATALOG_FILE
  const originalSha = process.env.FUTSCOUT_EA_CATALOG_SHA256
  const originalDirectory = process.cwd()
  try {
    const input = JSON.stringify({schemaVersion:1, edition:'FC27', version:'1202',
      snapshotId:'a'.repeat(64), sourceSha256:'b'.repeat(64),
      players:{'19':{playerId:'existing-profile', birthDate:'2000-03-01', gameBirthDate:'2000-02-29',
        gameName:'Nome EA', available:true, lastVersion:'1202', observedAt:'2026-12-17T00:00:00Z',
        potential:83, weight:75, reputation:1}}})
    fs.writeFileSync(file,input)
    // This fixture exercises the unbundled configuration. A real immutable
    // private binding in the checkout must never be bypassed or overwritten.
    process.chdir(root)
    process.env.FUTSCOUT_EA_CATALOG_FILE=file
    process.env.FUTSCOUT_EA_CATALOG_SHA256=createHash('sha256').update(input).digest('hex')
    const canonical = { id:'existing-profile', externalId:'19', dateOfBirth:new Date('2000-03-01') }
    assert.equal(selectedEaPlayer(canonical)?.gameName,'Nome EA')
    assert.equal(nativeProfile('19',canonical)?.dateOfBirth,'2000-02-29')
    assert.equal(selectedEaPlayer({...canonical,id:'other-profile'}),null)
    assert.equal(selectedEaPlayer({...canonical,dateOfBirth:new Date('2000-02-29')}),null)
    assert.equal(validGameBirthDate('2026-02-31'),false)
  } finally {
    process.chdir(originalDirectory)
    if (originalFile === undefined) delete process.env.FUTSCOUT_EA_CATALOG_FILE
    else process.env.FUTSCOUT_EA_CATALOG_FILE=originalFile
    if (originalSha === undefined) delete process.env.FUTSCOUT_EA_CATALOG_SHA256
    else process.env.FUTSCOUT_EA_CATALOG_SHA256=originalSha
    fs.unlinkSync(file)
    fs.rmdirSync(root)
  }
})
