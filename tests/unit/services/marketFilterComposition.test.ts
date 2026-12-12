import test from 'node:test'
import assert from 'node:assert/strict'
import { applyMarketValueWhere, marketValueWhere } from '../../../lib/economicData/catalog'
import { marketValueHeldEaIds } from '../../../lib/economicData/publicationHolds'
import { datasetReferenceScope } from '../../../lib/economicData/datasetReference'
import type { Prisma } from '../../../app/generated/prisma/client'

// A small relational fixture evaluator: exercises the actual Prisma predicates,
// without DB writes or importing the runtime database singleton.
function matches(row: unknown, condition: unknown): boolean {
  if (condition === null || typeof condition !== 'object') return row === condition
  const c = condition as Record<string, unknown>
  return Object.entries(c).every(([key, value]) => {
    if (key === 'mode') return true
    if (key === 'AND') return (Array.isArray(value) ? value : [value]).every(x => matches(row, x))
    if (key === 'OR') return (value as unknown[]).some(x => matches(row, x))
    if (key === 'NOT') return !(Array.isArray(value) ? value : [value]).some(x => matches(row, x))
    if (key === 'in') return (value as unknown[]).includes(row)
    if (key === 'notIn') return !(value as unknown[]).includes(row)
    if (key === 'not') return !matches(row, value)
    if (key === 'contains') return typeof row === 'string' && (c.mode === 'insensitive' ? row.toLowerCase().includes(String(value).toLowerCase()) : row.includes(String(value)))
    if (key === 'gt') return typeof row === 'number' && row > Number(value)
    if (key === 'gte') return typeof row === 'number' && row >= Number(value)
    if (key === 'lte') return typeof row === 'number' && row <= Number(value)
    if (key === 'some') return Array.isArray(row) && row.some(x => matches(x, value))
    if (key === 'is') return row !== null && row !== undefined && matches(row, value)
    return matches((row as Record<string, unknown> | null)?.[key], value)
  })
}
function player(id: string, ea: string, name: string, amount: number, currency = 'EUR') {
  return { id, externalId: ea, name, eaImportVisibility: 'PUBLIC', economicCurrents: [{ field: 'MARKET_VALUE', observation: { state: { provider: 'LIVE_FOOTBALL', field: 'MARKET_VALUE', context: 'REAL_WORLD', presence: 'VALUE', status: 'VALID', confidence: 'HIGH', matchState: 'MATCHED', currency, amount } } }] }
}
const target=player('alpha','74429','Alpha Diallo',25000), other=player('other','99999','Other Player',25000)
const rows=[target,other,player('expensive','88888','Alpha Diallo',100000),player('non-eur','77777','Alpha Diallo',25000,'USD'),player('held',marketValueHeldEaIds[0],'Alpha Diallo',25000)]
const ids=(where: Prisma.PlayerWhereInput, source=rows) => source.filter(x=>matches(x,where)).map(x=>x.id)

test('search + market range returns the exact matching set, not every player at that price',()=>{
 const where:Prisma.PlayerWhereInput={eaImportVisibility:'PUBLIC',OR:[{name:{contains:'alpha diallo',mode:'insensitive'}}]}
 applyMarketValueWhere(where,24999,25001);assert.deepEqual(ids(where),['alpha'])
 const previous:Prisma.PlayerWhereInput={eaImportVisibility:'PUBLIC',OR:[{name:{contains:'alpha diallo',mode:'insensitive'}}]};Object.assign(previous,marketValueWhere(24999,25001));assert.deepEqual(ids(previous),['alpha','other'])
})
test('FC IQ identity subset remains conjunctive with search and value filters',()=>{
 const where:Prisma.PlayerWhereInput={externalId:{in:['74429']},OR:[{name:{contains:'Alpha'}}]};applyMarketValueWhere(where,1,1000000);assert.deepEqual(ids(where),['alpha']);assert.deepEqual(where.externalId,{in:['74429']})
})
test('existing singleton or array AND, memberships, bounds and visibility remain restrictive',()=>{
 for(const AND of [{id:'alpha'},[{id:'alpha'}]]){const where:Prisma.PlayerWhereInput={AND,eaImportVisibility:'PUBLIC'};applyMarketValueWhere(where,25000,25000);assert.deepEqual(ids(where),['alpha']);applyMarketValueWhere(where,25001);assert.deepEqual(ids(where),[])}
})
test('market hold cannot be removed when joint-context search is moved later',()=>{
 const where:Prisma.PlayerWhereInput={OR:[{name:{contains:'Alpha'}}]};applyMarketValueWhere(where,24999,25001);delete where.OR;where.AND=[...(where.AND as Prisma.PlayerWhereInput[]),{OR:[{name:{contains:'Alpha'}}]}];assert.deepEqual(ids(where),['alpha'])
})
test('exact approved dataset branch remains available and cannot evade another identity predicate',()=>{
 const r=datasetReferenceScope[0],x=player(r.playerId,r.eaId,'Dataset Player',Number(r.amount));Object.assign(x.economicCurrents[0],{policyVersion:'owner-dcaribou-reference-v1'});Object.assign(x.economicCurrents[0].observation.state,{provider:'DCARIBOU_TRANSFERMARKT',contentHash:r.contentHash});const where:Prisma.PlayerWhereInput={externalId:{in:[r.eaId]}};applyMarketValueWhere(where,Number(r.amount),Number(r.amount));assert.deepEqual(ids(where,[x]),[r.playerId]);where.externalId={in:['OTHER']};assert.deepEqual(ids(where,[x]),[])
})
