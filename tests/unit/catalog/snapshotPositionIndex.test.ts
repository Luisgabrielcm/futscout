import assert from 'node:assert/strict'
import test from 'node:test'
import { snapshotPositionIndex } from '../../../lib/snapshotPositionIndex'
import { gameComparisonPositions } from '../../../lib/similarGamePlayers'

test('the snapshot index preserves the complete positional and overall window', () => {
  const positions = ['ATA', 'MEI', 'MC', 'LD', 'GOL', 'VOL']
  const players = Array.from({length: 150}, (_, n) => ({
    id: String(n), position: positions[n % positions.length], overall: 45 + n % 54,
    secondaryPositions: [positions[(n + 1) % positions.length], positions[(n + 3) % positions.length]],
  }))
  const indexed = snapshotPositionIndex(players)
  for (const player of players) {
    const {positions, related} = gameComparisonPositions(player)
    const allowed = [...positions, ...related]
    const expected = players.filter(row => Math.abs(row.overall - player.overall) <= 14 &&
      [row.position, ...row.secondaryPositions].some(position => allowed.includes(position)))
    const actual = [...indexed(allowed, player.overall - 14, player.overall + 14)]
    assert.deepEqual(actual.map(row => row.id).sort(), expected.map(row => row.id).sort())
  }
})
