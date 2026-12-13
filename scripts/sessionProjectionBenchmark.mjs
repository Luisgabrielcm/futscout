// Pure JS presentation cost, separate from HTTP/SQL. Run with node --import tsx.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { performance } from 'node:perf_hooks'

const rows = Number(process.env.SESSION_PROJECTION_ROWS ?? 1000)
assert.ok(Number.isInteger(rows) && rows > 0 && rows <= 50000)
const constructors = { number: 0, date: 0 }
for (const [key, kind] of [['NumberFormat', 'number'], ['DateTimeFormat', 'date']]) {
  const Native = Intl[key]
  Intl[key] = new Proxy(Native, { construct(target, args) {
    constructors[kind]++
    return Reflect.construct(target, args)
  } })
}
const { projectFC27PublicEconomics } = await import('../lib/fc27PublicProjection.ts')
const initializationConstructors = { ...constructors }
const cases = []
for (const context of ['GAME', 'REAL']) for (const locale of ['pt', 'en']) {
  constructors.number = 0; constructors.date = 0
  const hash = createHash('sha256')
  const start = performance.now(), cpu = process.cpuUsage()
  for (let i = 1; i <= rows; i++) {
    const id = `fixture-${i}`
    const manual = { salary: { weeklyEur: String(500 + (i % 100) * 500), taxType: 'GROSS', composition: 'BASE' },
      contract: { start: null, until: '2029-12-31', renewed: null },
      clause: { status: 'YES', amount: String(1000000 + i * 1000), currency: 'EUR', conditions: null, validUntil: null },
      revisions: { SALARY: 1, CONTRACT: 1, CLAUSE: 1 } }
    const wage = { playerId: id, weeklyEur: Number(manual.salary.weeklyEur), kind: 'MANUAL', source: 'FutScout',
      classification: { taxType: 'GROSS', composition: 'BASE', method: 'MANUAL_ENTRY' }, period: null, confidence: 'LOW', contractVerified: false }
    hash.update(JSON.stringify(projectFC27PublicEconomics(context, undefined, manual, undefined, wage, id, locale)))
  }
  const usage = process.cpuUsage(cpu)
  cases.push({ context, locale, rows, wallMs: performance.now() - start,
    cpuMs: (usage.user + usage.system) / 1000, constructors: { ...constructors }, outputSha256: hash.digest('hex') })
}
console.log(JSON.stringify({ synthetic: true, method: 'In-process projector plus synthetic fixture construction and JSON hashing; no SQL, HTTP or load simulation',
  initializationConstructors, cases }, null, 2))
