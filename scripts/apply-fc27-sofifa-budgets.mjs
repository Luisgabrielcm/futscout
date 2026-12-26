/** Offline SoFIFA supplement. No network, database writes, clubworth or name matching. */
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const [input, sourcePath, nativePath, output] = process.argv.slice(2)
assert(input && sourcePath && nativePath && output, 'expected baseline JSON, browser evidence, native EA export and output')
const sha = value => createHash('sha256').update(value).digest('hex')
const sourceBytes = readFileSync(sourcePath), nativeBytes = readFileSync(nativePath)
assert.equal(sha(sourceBytes), 'b9eb00dfd4b9d2fc64ad7f92c4bb866b6c929ff1053de5bf390f884ed84faac2')
assert.equal(sha(nativeBytes), '00c70c0a4dd7526110493b376de84cbcbbc3619aef25147a0926cae6d0ebbcdf')
const data = JSON.parse(readFileSync(input, 'utf8'))
assert.equal(sha(JSON.stringify(data)), '5007ea07609be9c53f67c00ca7cf3df61b941672b886444b61941731b521a617')
const source = JSON.parse(sourceBytes), native = JSON.parse(nativeBytes).teams
const ids = ['132681','1598','112638','131461','112372','264','211','280','111701','263','266','101047','393','1884','1874','267','278','101059','101100','110468','100135','113888','100325','110075','543','143']
assert.equal(source.rows.length, 26)
assert.deepEqual(source.rows.map(row => row.eaId).sort(), [...ids].sort())
for (const row of source.rows) {
  assert.equal(row.status, 'OBSERVED')
  assert.equal(row.version, 'FC27')
  assert(['Dec 16, 2026', '16 de dez. de 2026'].includes(row.roster))
  const url = new URL(row.url), pinned = new URL(row.rosterValue, 'https://sofifa.com')
  assert.equal(url.origin, 'https://sofifa.com')
  assert.equal(pinned.origin, 'https://sofifa.com')
  assert.equal(url.pathname.split('/')[2], row.eaId)
  assert.equal(pinned.pathname.split('/')[2], row.eaId)
  assert(pinned.pathname.includes('/270012/'))
  const team = native.find(team => String(team.teamid) === row.eaId)
  assert(team, 'native EA identity required')
  assert.equal(team.gender, 0)
  assert.equal(data.clubs[row.eaId][1], null, 'never overwrite any earlier budget')
  const budgetRows = row.finance.filter(value => /^(Transfer budget|Orçamento)/i.test(value))
  assert.equal(budgetRows.length, 1)
  const match = budgetRows[0].match(/€([0-9]+(?:\.[0-9]+)?)([KM])$/)
  assert(match, 'only the explicit EUR transfer-budget field is admitted')
  const amount = Number(match[1]) * (match[2] === 'M' ? 1_000_000 : 1_000)
  assert(Number.isSafeInteger(amount) && amount > 0)
  data.clubs[row.eaId][1] = {
    budgetEur: amount, sourceName: row.name, match: 'REVIEWED_ALIAS',
    evidence: {
      eaTeamId: Number(row.eaId), eaName: team.teamname, gender: 0,
      identityMethod: 'NATIVE_EA_TEAM_ID', sourceEdition: 'FC27',
      sourceRoster: '270012', sourceDate: '2026-12-16',
      sourceUrl: pinned.href, observedUrl: row.url, observedAt: row.at,
      sourceCaptureSha256: sha(sourceBytes), nativeExportSha256: sha(nativeBytes),
      rawEur: match[0], precision: match[2] === 'K' ? 'WHOLE_THOUSANDS' : match[1].includes('.') ? 'ONE_DECIMAL_MILLIONS' : 'WHOLE_MILLIONS',
      context: 'CAREER_TRANSFER_BUDGET_REFERENCE',
    },
  }
}
writeFileSync(output, JSON.stringify(data))
