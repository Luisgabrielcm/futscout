import { readdirSync } from 'node:fs'
import { join } from 'node:path'

export function discoverTests(directory = 'tests') {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = join(directory, entry.name).replaceAll('\\', '/')
    return entry.isDirectory() ? discoverTests(file) : file.endsWith('.test.ts') ? [file] : []
  }).sort()
}

export function partitionTests(all, snapshotFiles) {
  if (new Set(all).size !== all.length || new Set(snapshotFiles).size !== snapshotFiles.length)
    throw Error('TEST_PARTITION_DUPLICATE')
  const required = new Set(snapshotFiles)
  if (snapshotFiles.some(file => !all.includes(file))) throw Error('TEST_PARTITION_STALE_PATH')
  return { public: all.filter(file => !required.has(file)), private: all.filter(file => required.has(file)) }
}
