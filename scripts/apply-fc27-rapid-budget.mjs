/** Apply one reviewed identity to a frozen source. No database, network or name matcher. */
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const [input, htmlPath, teamsPath, output] = process.argv.slice(2)
assert(input && htmlPath && teamsPath && output, 'expected base JSON, frozen HTML, teams export, output')
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const htmlBytes = readFileSync(htmlPath), teamsBytes = readFileSync(teamsPath)
assert.equal(sha(htmlBytes), 'b2cc69975599fb071953398dd44f50996fd0413ca5070856c0ba9ebc85e8a48d')
assert.equal(sha(teamsBytes), '00c70c0a4dd7526110493b376de84cbcbbc3619aef25147a0926cae6d0ebbcdf')
const team = JSON.parse(teamsBytes).teams.filter(row => row.teamid === 310)
assert.equal(team.length, 1)
assert.equal(team[0].teamname, 'FC Rapid')
assert.equal(team[0].gender, 0)
const html = htmlBytes.toString('utf8').replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, '')
const rows = [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)]
  .filter(row => /Rapid București/.test(row[1]) && /fc27-budget/.test(row[1]))
assert.equal(rows.length, 1)
assert.match(rows[0][1], /data-eur-current="€3,82M"/)
const data = JSON.parse(readFileSync(input, 'utf8'))
assert.equal(data.version, 'FC27_BASE')
assert.equal(data.clubs['310'][1], null, 'never replace an existing budget')
data.clubs['310'][1] = {
  budgetEur: 3820000, sourceName: 'Rapid București', match: 'REVIEWED_ALIAS',
  evidence: {
    eaTeamId: 310, eaName: 'FC Rapid', gender: 0,
    htmlSha256: sha(htmlBytes), teamsExportSha256: sha(teamsBytes),
    observedAt: '2026-12-26', context: 'NEW_MANAGER_ORIGINAL_DEFAULT',
    identityUrl: 'https://www.fifacm.com/27/team/310/rapid-bucuresti',
  },
}
writeFileSync(output, JSON.stringify(data))
