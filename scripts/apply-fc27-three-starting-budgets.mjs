/** Offline supplement: three reviewed EA identities, no database or network access. */
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const [input, htmlPath, teamsPath, output] = process.argv.slice(2)
assert(input && htmlPath && teamsPath && output, 'expected base JSON, frozen HTML, teams export, output')
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const htmlBytes = readFileSync(htmlPath), teamsBytes = readFileSync(teamsPath)
const htmlSha256 = 'e2bdc106ee0d28176dd31be7afc31ea56065d6d7f10cf2427ff794f6ee7143f1'
assert.equal(sha(htmlBytes), htmlSha256)
assert.equal(sha(teamsBytes), '00c70c0a4dd7526110493b376de84cbcbbc3619aef25147a0926cae6d0ebbcdf')
const data = JSON.parse(readFileSync(input, 'utf8'))
assert.equal(sha(JSON.stringify(data)), '03c1a7ad77212ba853c8eb6697a38ec7e80e204830a5b0f74ac3f2609f6a03b5')
const teams = JSON.parse(teamsBytes).teams
const html = htmlBytes.toString('utf8').replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, '')
assert.match(html, /starting budgets apply to the first season only/i)
assert.match(html, /FC 27 Career Mode/)
const rows = [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)]
const reviewed = [
  { id: 1961, name: 'Cardiff City', raw: '€7,38M', amount: 7380000 },
  { id: 4, name: 'Bolton Wanderers', raw: '€5,61M', amount: 5610000 },
  { id: 149, name: 'Lincoln City', raw: '€4,85M', amount: 4850000 },
]
for (const item of reviewed) {
  const matches = teams.filter(row => row.teamid === item.id)
  assert.equal(matches.length, 1)
  assert.equal(matches[0].teamname, item.name)
  assert.equal(matches[0].gender, 0)
  assert.equal(data.clubs[item.id][1], null, 'never overwrite a published budget')
  const sourceRows = rows.map(row => [...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)]
    .map(cell => cell[1].replace(/<[^>]+>/g, '').trim()))
    .filter(cells => cells[3] === item.name)
  assert.equal(sourceRows.length, 1)
  assert.equal(sourceRows[0][2], item.raw)
  data.clubs[item.id][1] = {
    budgetEur: item.amount, sourceName: item.name, match: 'EXACT_NAME_GENDER',
    evidence: {
      eaTeamId: item.id, eaName: item.name, gender: 0, htmlSha256,
      sourceUrl: 'https://www.fifagamenews.com/fc-27-career-mode-transfer-budgets/',
      rawEur: item.raw, observedAt: '2026-12-26', context: 'NEW_MANAGER_FIRST_SEASON',
      identityUrl: `https://www.futship.com/team/${item.id}-${item.name.toLowerCase().replaceAll(' ', '-')}`,
    },
  }
}
writeFileSync(output, JSON.stringify(data))
