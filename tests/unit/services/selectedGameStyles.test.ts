import test from 'node:test'
import assert from 'node:assert/strict'
import { gameTraitFlags } from '../../../lib/gameTraitFlags'
import type { SelectedEaRow } from '../../../lib/selectedEaCatalog.server'
import { selectedGameStyles, selectedTraitState } from '../../../services/selectedGameStyles'

const native = (flags: NonNullable<SelectedEaRow['gameTraitFlags']>) => ({gameTraitFlags: flags}) as SelectedEaRow

test('explicit zero removes earlier PlayStyles, while incomplete input is not treated as zero', () => {
  assert.deepEqual(selectedGameStyles(native([0, 0, 0, 0])), [])
  assert.equal(selectedGameStyles({} as SelectedEaRow), null)
  assert.equal(gameTraitFlags({trait1: 0, trait2: 0, icontrait1: 0}), undefined)
})

test('native Plus takes precedence and unknown bits remain visible to validation', () => {
  const normal = selectedGameStyles(native([1, 0, 0, 0]))
  const plus = selectedGameStyles(native([1, 256, 1, 0]))
  assert.equal(normal?.length, 1)
  assert.equal(plus?.length, 1)
  assert.equal(normal?.[0].level,'normal')
  assert.equal(plus?.[0].level,'plus')
  assert.equal(selectedTraitState(native([1, 256, 1, 0]))?.status,'PARTIAL_OR_UNKNOWN')
})

test('FC27 1202 Falcone has Footwork Plus and the independent high trait remains unknown', () => {
  const player = native([0, 4096, 0, 2])
  assert.deepEqual(selectedGameStyles(player), [{ id: 'footwork', name: 'Footwork', level: 'plus' }])
  assert.deepEqual(selectedTraitState(player)?.unknown, [{ field: 'trait2', mask: 4096 }])
  assert.equal(selectedTraitState(player)?.status, 'PARTIAL_OR_UNKNOWN')
  assert.equal(selectedGameStyles(native([0, 2, 0, 0]))?.[0].level, 'normal')
})
