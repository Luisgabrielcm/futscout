import assert from 'node:assert/strict'
import test from 'node:test'
import { competitionVisualCandidates, competitionVisualTeamIds, verifiedCompetitionVisualClubs } from '../../../lib/clubCompetitionVisualIdentity'
import { uniqueClubRoster, groupClubSquad } from '../../../lib/clubPitchLayout'

test('visual identity includes standings-only participants, irrespective of their domestic league', () => {
  const candidates = competitionVisualCandidates([40, 496], [2026])
  const clubs = [...new Map(candidates.map(({ member }) => [member.clubId, {
    id: member.clubId, slug: member.slug, externalId: member.eaClubId,
    apiFootballId: member.providerTeamId, leagueId: member.expectedCatalogLeagueId,
  }])).values()]
  assert.ok(clubs.length > 1)
  const ids = competitionVisualTeamIds([{ fixtures: [{ homeId: 40, awayId: 40 }], standings: [{ rows: [{ teamId: 496 }] }] }])
  assert.deepEqual(ids, [40, 496])
  const resolved = verifiedCompetitionVisualClubs(ids, [2026], clubs)
  assert.ok(resolved.some(row => row.teamId === 40))
  assert.ok(resolved.some(row => row.teamId === 496))
  const changed = clubs.map(club => ({ ...club, slug: 'unexpected', apiFootballId: 999999 }))
  assert.deepEqual(verifiedCompetitionVisualClubs(ids, [2026], changed), [])
  assert.deepEqual(verifiedCompetitionVisualClubs(ids, [2099], clubs), [])
})

test('a player occurs once in the complete roster, including reserves and unknown positions', () => {
  const players = ['GOL', 'MC', 'UNKNOWN'].map((position, i) => ({ id: String(i), slug: String(i), name: String(i),
    position, officialOverall: 75, secondaryPosition: null, secondaryPositions: [], potential: null, marketValue: null, imageUrl: null }))
  const before = JSON.stringify(players)
  const unique = uniqueClubRoster([...players, players[1]])
  assert.deepEqual(unique.map(player => player.id), ['0', '1', '2'])
  assert.equal(groupClubSquad([...players, players[1]]).flatMap(group => group.players).length, 3)
  assert.equal(JSON.stringify(players), before)
})
