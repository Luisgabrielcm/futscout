import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parsePublicCompilationTasks } from '../../../lib/publicReadCompilation'

test('compiler accepts only bounded fixed public readers and rejects executable or extra fields', () => {
  const valid = [{kind:'player',slug:'player-1'},{kind:'club',slug:'club-1',context:'GAME'},{kind:'league',slug:'league-1',context:'REAL'},{kind:'directory',locale:'en',context:'REAL'}]
  assert.deepEqual(parsePublicCompilationTasks(JSON.stringify(valid)),valid)
  for (const invalid of [[], [valid[0],valid[0]], [...valid,valid[0]], null, [{kind:'sql',sql:'SELECT 1'}], [{kind:'player',slug:'x',sql:'SELECT 1'}],
    [{kind:'player',slug:'../../private'}], [{kind:'club',slug:'x',context:'ADMIN'}], [{kind:'directory',locale:'fr',context:'GAME'}]])
    assert.throws(()=>parsePublicCompilationTasks(JSON.stringify(invalid)),/PUBLIC_COMPILE/)
})
