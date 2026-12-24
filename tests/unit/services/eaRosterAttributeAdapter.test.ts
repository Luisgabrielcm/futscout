import test from'node:test'
import assert from'node:assert/strict'
import{EA_OUTFIELD_ATTRIBUTE_FIELDS,outfieldRosterAttributes,keeperRosterAttributes}from'../../../lib/eaRosterAttributeAdapter'
test('stored outfield card groups remain distinct from individual dribbling; no averaging',()=>{
 const raw:Record<string,unknown>=Object.fromEntries(Object.values(EA_OUTFIELD_ATTRIBUTE_FIELDS).map(k=>[k,50]));raw.preferredposition1=25;raw.pacdiv=96;raw.driref=92;raw.dribbling=94
 const result=outfieldRosterAttributes(raw);assert.equal(result.pace,96);assert.equal(result.dribbling,92);assert.equal(result.dribblingStat,94)
 raw.acceleration=0;assert.equal(outfieldRosterAttributes(raw).acceleration,0)
})
test('keeper extraction contains only stored GK fields, not dual card fields',()=>{
 const raw={preferredposition1:0,gkdiving:70,gkhandling:71,gkkicking:72,gkpositioning:73,gkreflexes:74,pacdiv:99}
 assert.deepEqual(keeperRosterAttributes(raw),{gkDiving:70,gkHandling:71,gkKicking:72,gkPositioning:73,gkReflexes:74})
 assert.throws(()=>keeperRosterAttributes({...raw,preferredposition1:25}),/POSITION/)
})
test('GK dual card fields cannot be written as outfield composites, missing source fields cannot be fabricated',()=>{
 assert.throws(()=>outfieldRosterAttributes({preferredposition1:0}),/GOALKEEPER/)
 assert.throws(()=>outfieldRosterAttributes({preferredposition1:25}),/MISSING/)
})
