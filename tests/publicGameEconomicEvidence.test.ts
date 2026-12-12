import assert from 'node:assert/strict'
import test from 'node:test'
import { extractPublicGameEconomics, publicHtmlText } from '../lib/publicGameEconomicEvidence'
const identity = {playerId:'uuid',eaId:'123',slug:'exact-123',name:'Exact Player',deploymentId:'dpl_exact'}
const html = (amount='£ 95.000',suffix='') => `<html data-dpl-id="dpl_exact"><head><link rel="canonical" href="https://futscout.vercel.app/pt/jogadores/exact-123"/></head><body><section class="playerHeader gameProfileHeader"><h1>Exact Player</h1><dl><dt>Salário semanal</dt><dd>${amount}</dd><dt>Contrato até</dt><dd>2029</dd></dl></section>${suffix}</body></html>`
test('extracts the actual Game header only, retaining original spaces, currency and separators',()=>{
 const proof=extractPublicGameEconomics(html('€&nbsp;95.000'),identity,'pt')
 assert.equal(proof.cells[0].value,'€\u00a095.000');assert.equal(proof.cells[1].value,'2029')
 assert.equal(proof.identityMethod,'UNIQUE_DATABASE_EA_ID_TO_EXACT_PUBLIC_CANONICAL_URL')
 assert.equal(publicHtmlText('A&#x27; &amp; B'),'A\' & B')
})
test('rejects changed canonical identity, deployment, player or missing economic header',()=>{
 assert.throws(()=>extractPublicGameEconomics(html().replace('dpl_exact','dpl_other'),identity,'pt'),/DEPLOYMENT/)
 assert.throws(()=>extractPublicGameEconomics(html().replace('exact-123','wrong-456'),identity,'pt'),/IDENTITY/)
 assert.throws(()=>extractPublicGameEconomics(html().replace('Exact Player','Other Player'),identity,'pt'),/PLAYER/)
 assert.throws(()=>extractPublicGameEconomics(html().replace('playerHeader gameProfileHeader','other'),identity,'pt'),/UNAVAILABLE/)
})
test('does not use similar-player amounts, RSC strings, hidden values or duplicate fields',()=>{
 const proof=extractPublicGameEconomics(html('—','<aside><dt>Salário semanal</dt><dd>€ 900</dd></aside>'),identity,'pt')
 assert.equal(proof.cells[0].value,'—')
 assert.throws(()=>extractPublicGameEconomics(html('<span hidden>€ 1</span>'),identity,'pt'),/HIDDEN/)
 assert.throws(()=>extractPublicGameEconomics(html().replace('</dl>','<dt>Salário semanal</dt><dd>1</dd></dl>'),identity,'pt'),/AMBIGUOUS/)
})
