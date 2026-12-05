import test from'node:test'
import assert from'node:assert/strict'
import{EA_OUTFIELD_ATTRIBUTE_FIELDS,outfieldRosterAttributes}from'../../../lib/eaRosterAttributeAdapter'
test('stored outfield card groups remain distinct from individual dribbling; no averaging',()=>{
 const raw:Record<string,unknown>=Object.fromEntries(Object.values(EA_OUTFIELD_ATTRIBUTE_FIELDS).map(k=>[k,50]));raw.preferredposition1=25;raw.pacdiv=96;raw.driref=92;raw.dribbling=94
 const result=outfieldRosterAttributes(raw);assert.equal(result.pace,96);assert.equal(result.dribbling,92);assert.equal(result.dribblingStat,94)
 raw.acceleration=0;assert.equal(outfieldRosterAttributes(raw).acceleration,0)
})
test('GK dual card fields cannot be written as outfield composites, missing source fields cannot be fabricated',()=>{
 assert.throws(()=>outfieldRosterAttributes({preferredposition1:0}),/GOALKEEPER/)
 assert.throws(()=>outfieldRosterAttributes({preferredposition1:25}),/MISSING/)
})
