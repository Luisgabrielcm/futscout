import test from 'node:test'
import assert from 'node:assert/strict'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import * as crypto from 'node:crypto'
import * as economic from '../../../lib/adminEconomic'

const manual = loadCatalogModule<typeof import('../../../services/adminEconomic.server')>('services/adminEconomic.server.ts', {
  'server-only': {}, '../lib/prisma': { prisma: {} }, './adminAuth.server': {},
  'node:crypto': crypto, '../lib/adminEconomic': economic,
})
for (const code of ['P1017', 'P2028', 'P1001', 'P2024', 'ECONNRESET', '57014']) {
  test(`manual read ${code} is not absence and cannot fall through economic precedence`, async () => {
    const error = Object.assign(Error('private database detail'), { code })
    const db = { $queryRaw: async () => { throw error } }
    await assert.rejects(manual.readManualEconomics(['p'], false, db as never), e => e === error)
  })
}
for (const error of [{ code: 'P2010', meta: { code: '42P01' } }, { code: 'P2021' }]) {
  test(`uninstalled additive view ${JSON.stringify(error)} retains explicit legacy compatibility`, async () => {
    const db = { $queryRaw: async () => { throw error } }
    assert.equal((await manual.readManualEconomics(['p'], false, db as never)).size, 0)
    await assert.rejects(manual.readManualEconomics(['p'], true, db as never), e => e === error)
  })
}
