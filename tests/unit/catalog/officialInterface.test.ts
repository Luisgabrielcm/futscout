import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import UiButton, {buttonClass} from '../../../app/components/UiButton'
import {interfaceRoleAudit} from '../../../scripts/interfaceRoleAudit.mjs'

test('native button preserves form, ref, selected and disabled semantics; busy keeps its label width',()=>{
 const html=renderToStaticMarkup(createElement(UiButton,{type:'submit',name:'save',value:'yes',variant:'primary',loading:true,'aria-label':'Salvar'},'Salvar'))
 assert.match(html,/type="submit"/);assert.match(html,/name="save"/);assert.match(html,/value="yes"/)
 assert.match(html,/disabled=""/);assert.match(html,/aria-busy="true"/);assert.match(html,/dsButtonContent">Salvar/)
 assert.match(html,/dsButtonSpinner" aria-hidden="true"/)
 assert.match(buttonClass('danger','compact'),/dsButton-danger dsButton-compact/)
 assert.match(buttonClass('selection'),/dsButton-selection/)
})

test('new controls and raw UI colours require a semantic role instead of silently enlarging legacy exceptions',async()=>{
 const current=await interfaceRoleAudit(process.cwd()),baseline=JSON.parse(await readFile('tests/fixtures/interface-role-exceptions.json','utf8'))
 const counts=(rows:unknown[])=>{const map=new Map<string,number>();for(const row of rows){const key=JSON.stringify(row);map.set(key,(map.get(key)??0)+1)}return map}
 for(const key of ['legacyControls','inlineColors','rawUiColors'] as const){const known=counts(baseline[key]);for(const [entry,n]of counts(current[key]))assert(n<=(known.get(entry)??0),`New unclassified ${key}: ${entry}`)}
 assert(current.routes.length>20);assert(current.components.length>80)
})
