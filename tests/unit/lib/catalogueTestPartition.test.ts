import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { discoverTests, partitionTests } from '../../../scripts/catalogueTestPartition.mjs'

test('public and private gates cover every test exactly once; new files default to public', () => {
  const files = discoverTests(), required = JSON.parse(readFileSync('scripts/snapshotTestFiles.json', 'utf8'))
  const groups = partitionTests(files, required)
  assert.deepEqual([...groups.public, ...groups.private].sort(), files)
  assert.equal(groups.public.filter((file: string) => groups.private.includes(file)).length, 0)
  const added = partitionTests([...files, 'tests/new-independent.test.ts'], required)
  assert(added.public.includes('tests/new-independent.test.ts'))
  assert.throws(() => partitionTests(files, [...required, required[0]]), /DUPLICATE/)
  assert.throws(() => partitionTests(files, [...required, 'tests/deleted.test.ts']), /STALE_PATH/)
})
