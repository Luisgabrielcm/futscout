import test from 'node:test'
import assert from 'node:assert/strict'
import { gameCareerTraits } from '../../../lib/fc27CareerTraits'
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
  const plus = selectedGameStyles(native([1, 8192, 1, 0]))
  assert.equal(normal?.length, 1)
  assert.equal(plus?.length, 1)
  assert.equal(normal?.[0].level,'normal')
  assert.equal(plus?.[0].level,'plus')
  assert.equal(selectedTraitState(native([1, 8192, 1, 0]))?.status,'PARTIAL_OR_UNKNOWN')
})

test('FC27 1202 Falcone has Footwork Plus and Leadership remains a Career trait', () => {
  const player = native([0, 4096, 0, 2])
  assert.deepEqual(selectedGameStyles(player), [{ id: 'footwork', name: 'Footwork', level: 'plus' }])
  assert.deepEqual(selectedTraitState(player)?.unknown, [])
  assert.equal(selectedTraitState(player)?.status, 'IDENTIFIED')
  assert.deepEqual(gameCareerTraits(4096), ['leadership'])
  assert.equal(selectedGameStyles(native([0, 2, 0, 0]))?.[0].level, 'normal')
})

test('Career trait additions and removals follow raw flags independently of PlayStyles', () => {
  assert.deepEqual(gameCareerTraits(256 | 512 | 2048 | 4096), ['solid-player', 'team-player', 'injury-prone', 'leadership'])
  assert.deepEqual(gameCareerTraits(512 | 4096), ['team-player', 'leadership'])
  assert.deepEqual(gameCareerTraits(2048), ['injury-prone'])
  assert.deepEqual(gameCareerTraits(0), [])
  assert.deepEqual(selectedTraitState(native([0, 1024, 0, 0]))?.unknown, [{ field: 'trait2', mask: 1024 }])
  assert.deepEqual(selectedGameStyles(native([0, 256 | 512, 0, 0])), [])
  assert.equal(selectedTraitState(native([0, 256 | 512, 0, 0]))?.status, 'CONFIRMED_ABSENT')
  assert.deepEqual(selectedTraitState(native([0, 256 | 512, 0, 512]))?.unknown, [{ field: 'icontrait2', mask: 512 }])
})
