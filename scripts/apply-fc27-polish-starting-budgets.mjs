/** Offline, hash-pinned supplement. No database, network, clubworth or name matcher. */
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const [input, htmlPath, teamsPath, output, legacyPath, originalBudgetPath] = process.argv.slice(2)
assert(input && htmlPath && teamsPath && output && legacyPath && originalBudgetPath,
  'expected base JSON, Polish HTML, teams export, output, legacy identity, Original Career HTML')
const sha = value => createHash('sha256').update(value).digest('hex')
const htmlBytes = readFileSync(htmlPath), teamsBytes = readFileSync(teamsPath)
const htmlSha256 = '910c7d6d9f45e995392528c01ecb87b7ff2ffa2f5012d55268c7c7bdafc6f8ca'
assert.equal(sha(htmlBytes), htmlSha256)
assert.equal(sha(teamsBytes), '00c70c0a4dd7526110493b376de84cbcbbc3619aef25147a0926cae6d0ebbcdf')
const data = JSON.parse(readFileSync(input, 'utf8'))
assert.equal(sha(JSON.stringify(data)), '947a3b309ed76db4e9385d9d9a89810b83c4831c2f9497416b39bcbbbdcf8147')
const html = htmlBytes.toString('utf8')
assert.match(html, /Budżety transferowe na start kariery/)
assert.match(html, /8 grudnia 2026/)
assert.match(html, /12\.12\.2026/)
assert.match(html, /fifacm\.com\/teams\?league=66/)
const table = html.match(/<table\b[^>]*>([\s\S]*?)<\/table>/i)?.[1]
assert(table)
const text = value => value.replace(/<[^>]+>/g, '').replaceAll('&nbsp;', ' ').replaceAll('\u00a0', ' ').replace(/\s+/g, ' ').trim()
const rows = [...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(row =>
  [...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(cell => text(cell[1]))).filter(row => row.length)
assert.equal(rows.length, 18)
const teams = JSON.parse(teamsBytes).teams
for (const item of [
  { id: 110749, name: 'Zagłębie Lubin', raw: '3,2 mln €', amount: 3200000 },
  { id: 131464, name: 'Wieczysta Kraków', raw: '3,3 mln €', amount: 3300000 },
]) {
  const team = teams.filter(row => row.teamid === item.id)
  assert.equal(team.length, 1)
  assert.equal(team[0].teamname, item.name)
  assert.equal(team[0].gender, 0)
  const row = rows.filter(row => row[0] === item.name)
  assert.equal(row.length, 1)
  assert.equal(row[0][5], item.raw)
  assert.equal(data.clubs[item.id][1], null, 'never overwrite a published reference')
  data.clubs[item.id][1] = {
    budgetEur: item.amount, sourceName: item.name, match: 'EXACT_NAME_GENDER',
    evidence: {
      eaTeamId: item.id, eaName: item.name, gender: 0, eaLeagueId: 66,
      sourceUrl: 'https://nienagrani.pl/ea-fc-27-ekstraklasa-oceny-druzyn-zawodnikow/',
      htmlSha256, sourceEdition: 'FC27', sourceUpdate: '2026-12-08',
      sourceReadAt: '2026-12-12', observedAt: '2026-12-26',
      context: 'NEW_MANAGER_STARTING_BUDGET', rawEur: item.raw,
      precision: 'ONE_DECIMAL_MILLIONS',
    },
  }
}
const legacyBytes = readFileSync(legacyPath), originalBytes = readFileSync(originalBudgetPath)
assert.equal(sha(legacyBytes), '6294ccae56409e1483a2d0eaf4dcf9bc6336e9d2bb1bbf1c7c63fe05858d21c0')
assert.equal(sha(originalBytes), 'b2cc69975599fb071953398dd44f50996fd0413ca5070856c0ba9ebc85e8a48d')
const identity = JSON.parse(legacyBytes)
assert.equal(identity.oldDbSha256, '8f18196a8204ae1af39b4a8f00db1a90d6d165847cb4bcc771caf6e3cdf95fdc')
assert.deepEqual(identity.old, [{ teamid: 113301, teamname: 'Hyderabad FC', gender: 0 }])
assert.deepEqual(identity.current, [{ teamid: 113301, teamname: 'SC Delhi', gender: 0 }])
assert(identity.oldLeagueLinks.some(row => row.leagueid === 2149))
assert.equal(teams.find(row => row.teamid === 113301)?.teamname, 'SC Delhi')
const original = originalBytes.toString('utf8').replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, '')
assert.match(original, /Manager Original Career/)
const delhiRows = [...original.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)]
  .filter(row => /Hyderabad/.test(row[1]) && /fc27-budget/.test(row[1]))
assert.equal(delhiRows.length, 1)
assert.match(delhiRows[0][1], /data-eur-current="€0,68M"/)
assert.equal(data.clubs['113301'][1], null)
data.clubs['113301'][1] = {
  budgetEur: 680000, sourceName: 'Hyderabad', match: 'REVIEWED_ALIAS',
  evidence: {
    eaTeamId: 113301, eaName: 'SC Delhi', gender: 0, eaLeagueId: 2149,
    previousEaName: 'Hyderabad FC', previousEaEdition: 'FC26',
    identitySha256: sha(legacyBytes), previousEaDatabaseSha256: identity.oldDbSha256,
    sourceUrl: 'https://fifauteam.com/transfer-budget-list-fc-27-career-mode/',
    htmlSha256: sha(originalBytes), rawEur: '€0,68M', observedAt: '2026-12-26',
    context: 'NEW_MANAGER_ORIGINAL_DEFAULT', precision: 'TWO_DECIMALS_MILLIONS',
    identityUrl: 'https://www.indiansuperleague.com/news/super-sunday-double-header-jamshedpur-bengaluru-play-hosts-to-mohammedan-sporting-and-sc-delhi',
  },
}
writeFileSync(output, JSON.stringify(data))
