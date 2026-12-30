import assert from 'node:assert/strict'
import test from 'node:test'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
import {Prisma} from '../../../app/generated/prisma/client'
import {resolvePlayerSearch} from '../../../lib/globalSearch'
import {foldSearchSql} from '../../../lib/searchSql'

test('SQL ignores discretionary hyphens instead of inventing word boundaries',()=>{
 const folded=foldSearchSql(Prisma.sql`p.name`)
 assert.ok(folded.values.some(value=>typeof value==='string'&&value.includes('\u00ad')))
})
test('outer SQL owns name intent, citizenship and secondary positions even with a membership predicate',()=>{
 const {potentialPageSql}=loadCatalogModule<typeof import('../../../lib/futscoutPotential/catalog')>('lib/futscoutPotential/catalog.ts',{
 '../nativeFc27Profile.server':{nativePotentialIds:()=>[],nativePotentialJson:()=>[]},
 '../selectedEaCatalog.server':{selectedEaCatalog:()=>null},
 '../economicData/catalog':{marketValueSql:Prisma.sql`p."marketValue"`},
 '../indexedCatalogueRead':{indexedCatalogueReadsEnabled:()=>false},
 })
 for(const context of ['GAME','REAL']as const){
 const french=potentialPageSql({...resolvePlayerSearch({search:'atacantes franceses'}),membershipContext:context,sort:'overall-desc'},undefined,undefined,Prisma.sql`TRUE`)
 assert.ok(french.values.some(value=>Array.isArray(value)&&value.includes('France')))
 assert.match(french.text,/secondaryPositions/)
 assert.ok(!french.values.some(value=>typeof value==='string'&&value.includes('%frances%')))
 const name=potentialPageSql({search:'João Félix',sort:'relevance',membershipContext:context},undefined,undefined,Prisma.sql`TRUE`)
 assert.match(name.text,/normalize\(/);assert.match(name.text,/"searchRank" DESC/)
 assert.ok(name.values.includes('% joao%'));assert.ok(name.values.includes('% felix%'))
 assert.ok(!name.text.includes('nationality ILIKE'))
 }
})
