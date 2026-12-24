import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {test} from 'node:test'
import {FC_IQ_CODES,decodeFcIq,fcIqView} from '../../../lib/fcIq'
import {englishFcIqFocus,englishFcIqRole} from '../../../lib/i18n/fcIq'

test('four previously missing lists use named native enum/localization evidence, preserving role identity',()=>{
 const cases = [
  [38,'PE','Ala','+',['Equilibrado','Ataque','Versátil'],'Winger',['Balanced','Attack','Versatile']],
  [101,'GOL','Goleiro','++',['Defesa','Equilibrado'],'Goalkeeper',['Defend','Balanced']],
  [132,'MEI','Atacante sombra','++',['Ataque'],'Shadow Striker',['Attack']],
  [141,'ATA','Centroavante','++',['Ataque','Apoio','Versátil'],'Advanced Forward',['Attack','Support','Versatile']],
 ] as const
 for(const[code,position,name,familiarity,focuses,enRole,enFocuses]of cases){
  const row=decodeFcIq([code]).roles[0]
  assert.deepEqual([row.position,row.name,row.familiarity],[position,name,familiarity])
  assert.deepEqual(row.availableFocuses,[...focuses])
  assert.equal(row.focusEvidence,'NATIVE_ENUM_LOCALIZATION_CORROBORATED')
  assert.equal(row.evidence,'USER_TRANSCRIBED_VISUAL') // The role mapping is still visual, distinct from focus proof.
  assert.equal(row.assignedFocus,null)
  assert.equal(englishFcIqRole(row.name,row.position),enRole)
  assert.deepEqual(row.availableFocuses?.map(englishFcIqFocus),[...enFocuses])
 }
})

test('the other 88 dictionaries remain byte-equivalent and specialization behavior is preserved',()=>{
 const other=Object.fromEntries(Object.entries(FC_IQ_CODES).filter(([code])=>![38,101,132,141].includes(Number(code))))
 assert.equal(createHash('sha256').update(JSON.stringify(other)).digest('hex'),'3fb629aff3baafc7e47fce4541767de7d718279976eaecc5e17a433942c0864b')
 assert.equal(Object.keys(FC_IQ_CODES).length,92)
 assert.equal(Object.values(FC_IQ_CODES).filter(r=>r.availableFocuses?.length).length,92)
 assert.equal(fcIqView([0,0,0]).status,'NO_SPECIALIZATION')
 assert.equal(fcIqView([107]).status,'UNAVAILABLE')
 assert.equal(fcIqView([101]).status,'SPECIALIZED')
 assert.deepEqual(decodeFcIq([101,101,0]).roles.map(x=>x.code),[101])
})
