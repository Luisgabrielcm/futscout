import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { discoverTests, partitionTests } from './catalogueTestPartition.mjs'

const scope = process.argv[2]
if (!['public', 'private', 'all'].includes(scope)) throw Error('TEST_SCOPE_REQUIRED')
const all = discoverTests()
const partition = partitionTests(all, JSON.parse(readFileSync(new URL('./snapshotTestFiles.json', import.meta.url))))
const files = scope === 'all' ? all : partition[scope]
if (!files.length) throw Error('EMPTY_TEST_SCOPE')
console.log(`Catalogue tests: ${scope}, ${files.length} files`)
const result = spawnSync(process.execPath, ['--import', 'tsx', '--test', '--test-concurrency=4',
  '--test-reporter=./scripts/requireExecutedTests.mjs', ...files], { stdio: 'inherit', env: process.env })
if (result.error || result.signal) throw Error('TEST_PROCESS_FAILED')
process.exitCode = result.status ?? 1
