import assert from 'node:assert/strict'
import {test} from 'node:test'
import {tacticalPitchRows} from '../../../lib/tacticalPitch'
import {SQUAD_FORMATIONS,squadSlots,type SquadFormation} from '../../../lib/squadBuilder'
import {XI_FORMATIONS} from '../../../lib/clubPitchLayout'

for(const formation of Object.keys(SQUAD_FORMATIONS) as SquadFormation[]) {
  test(`${formation}: preserves every tactical identity, expands the pitch and never overlaps grid cells`,()=>{
    const slots=squadSlots(formation),before=JSON.stringify(slots),bands=tacticalPitchRows(slots)
    const placed=bands.flat()
    assert.equal(placed.length,11)
    assert.deepEqual(placed.map(p=>p.slot.id).sort(),slots.flat().map(s=>s.id).sort())
    assert.equal(JSON.stringify(slots),before,'presentation cannot modify saved slots')
    for(const band of bands){
      const ordered=[...band].sort((a,b)=>a.column-b.column)
      for(let i=0;i<ordered.length;i++){
        const p=ordered[i]
        assert(p.column>=1 && p.column+4<=21)
        if(i)assert(ordered[i-1].column+4<=p.column,'no overlapping horizontal spans')
      }
    }
    const keeper=placed.find(p=>p.slot.position==='GOL')!
    assert.equal(keeper.column,9)
    assert(bands.at(-1)!.includes(keeper))
    const defense=placed.filter(p=>['LE','LD'].includes(p.slot.position))
    assert.deepEqual(defense.map(p=>p.column).sort((a,b)=>a-b),formation.startsWith('3-')?[]:[1,17])
  })
}
for(const formation of XI_FORMATIONS)test(`suggested ${formation.name}: retains exact selected slots`,()=>{
  const rows=formation.rows.map((row,i)=>row.map((position,j)=>({id:`${i}-${j}`,position})))
  assert.equal(tacticalPitchRows(rows).flat().length,11)
})
const depth=(formation:SquadFormation)=>new Map(tacticalPitchRows(squadSlots(formation)).flatMap((band,i)=>band.map(({slot})=>[slot.id,i] as const)))
test('4-3-3 flat, holding, attack and defend use their actual midfield depths',()=>{
  const flat=depth('4-3-3-flat');assert.equal(flat.get('1-0'),flat.get('1-1'));assert.equal(flat.get('1-1'),flat.get('1-2'))
  const holding=depth('4-3-3');assert(holding.get('1-1')!>holding.get('1-0')!);assert.equal(holding.get('1-0'),holding.get('1-2'))
  const attack=depth('4-3-3-attack');assert(attack.get('1-1')!<attack.get('1-0')!)
  const defend=depth('4-3-3-defend');assert(defend.get('1-0')!>defend.get('1-1')!);assert.equal(defend.get('1-0'),defend.get('1-2'))
})
test('diamond, two attacking midfielders and back-five keep their distinct structures',()=>{
  assert.equal(tacticalPitchRows(squadSlots('4-1-2-1-2')).length,6)
  assert.deepEqual(tacticalPitchRows(squadSlots('4-3-2-1')).map(r=>r.length),[1,2,3,4,1])
  assert.deepEqual(tacticalPitchRows(squadSlots('5-3-2')).map(r=>r.length),[2,3,5,1])
  assert.deepEqual(tacticalPitchRows(squadSlots('4-2-3-1')).map(r=>r.length),[1,3,2,4,1])
  assert.deepEqual(tacticalPitchRows(squadSlots('4-4-2-holding')).map(r=>r.length),[2,4,4,1])
})
test('official broad roles use recorded row order without guessing a preferred position',()=>{
  const rows=[['F','F','F'],['M','M','M'],['D','D','D','D'],['G']].map((r,i)=>r.map((position,j)=>({id:`${i}-${j}`,position})))
  assert.deepEqual(tacticalPitchRows(rows).map(r=>r.map(p=>p.slot.id)),rows.map(r=>r.map(p=>p.id)))
  assert.deepEqual(tacticalPitchRows([]),[])
})
