import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parsePublicCompilationTasks, publicCompilationRootKinds, publicDirectorySections } from '../../../lib/publicReadCompilation'

test('compiler accepts only bounded fixed public readers and rejects executable or extra fields', () => {
  const valid = [{kind:'player',slug:'player-1'},{kind:'club',slug:'club-1',context:'GAME'},{kind:'league',slug:'league-1',context:'REAL'},{kind:'directory',locale:'en',context:'REAL'}]
  assert.deepEqual(parsePublicCompilationTasks(JSON.stringify(valid.slice(0,3))),valid.slice(0,3))
  assert.deepEqual(parsePublicCompilationTasks(JSON.stringify([valid[3]])),[valid[3]])
  const membership={kind:'membership',slug:'membership-002000'}
  assert.deepEqual(parsePublicCompilationTasks(JSON.stringify([membership])),[membership])
  for (const invalid of [[], [valid[0],valid[0]], [...valid,valid[0]], null, [{kind:'sql',sql:'SELECT 1'}], [{kind:'player',slug:'x',sql:'SELECT 1'}],
    [{kind:'player',slug:'../../private'}], [{kind:'club',slug:'x',context:'ADMIN'}], [{kind:'directory',locale:'fr',context:'GAME'}],valid,
    [membership,valid[0]],[{kind:'membership',slug:'membership-000001'}],[{kind:'membership',slug:'../../private'}]])
    assert.throws(()=>parsePublicCompilationTasks(JSON.stringify(invalid)),/PUBLIC_COMPILE/)
})

test('bounded directory sections preserve complete root coverage and reject arbitrary readers',()=>{
  for(const context of ['GAME','REAL'] as const){
    const tasks=publicDirectorySections.map(section=>({kind:'directory' as const,context,locale:'en' as const,section}))
    for(const task of tasks)assert.deepEqual(parsePublicCompilationTasks(JSON.stringify([task])),[task])
    assert.deepEqual([...publicCompilationRootKinds(tasks)].sort(),[...publicCompilationRootKinds([{kind:'directory',context,locale:'en'}])].sort())
  }
  for(const section of ['sql','../../private','',null])assert.throws(()=>parsePublicCompilationTasks(JSON.stringify([{kind:'directory',context:'GAME',locale:'en',section}])),/PUBLIC_COMPILE/)
})
