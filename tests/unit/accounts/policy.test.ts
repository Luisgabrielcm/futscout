import {test} from 'node:test'
import assert from 'node:assert/strict'
import {accountReturnTo,requireSameOrigin,sanitizedAuthResult,registrationReadiness} from '../../../lib/accounts/policy'
import {emptyPersonalDocument,personalDocument,importPersonalDocument} from '../../../lib/accounts/document'

test('return URLs stay internal and remove authentication secrets without losing catalogue filters',()=>{
 assert.equal(accountReturnTo('https://evil.test/pt','https://futscout.test'),' /pt'.trim())
 assert.equal(accountReturnTo('/en/jogadores?q=test&page=2&token=secret#results','https://futscout.test','en'),'/en/jogadores?q=test&page=2#results')
 assert.equal(accountReturnTo('/en/conta/redefinir-senha','https://futscout.test','en'),'/en')
})
test('private mutations require the exact origin',()=>{
 assert.throws(()=>requireSameOrigin(new Request('https://futscout.test/api/account/workspace',{headers:{origin:'https://evil.test'}}),'https://futscout.test'))
 assert.throws(()=>requireSameOrigin(new Request('https://futscout.test/api/account/workspace',{headers:{origin:'https://futscout.test','sec-fetch-site':'cross-site'}}),'https://futscout.test'))
 requireSameOrigin(new Request('https://futscout.test/api/account/workspace',{headers:{origin:'https://futscout.test'}}),'https://futscout.test')
})
test('auth JSON recursively excludes session and provider credentials',()=>{
 assert.deepEqual(sanitizedAuthResult({token:'private',user:{id:'a'},session:{token:'private',ipAddress:'private'},accounts:[{accessToken:'private',refreshToken:'private',idToken:'private',providerId:'google'}]}),{user:{id:'a'},session:{},accounts:[{providerId:'google'}]})
 assert.equal(registrationReadiness({}).ready,false)
})
test('personal documents preserve Game and Real separately and reject duplicates and invalid payloads',()=>{
 const doc=emptyPersonalDocument();doc.favorites.GAME=['haaland'];doc.favorites.REAL=['haaland'];assert.deepEqual(personalDocument(doc),doc)
 assert.throws(()=>personalDocument({...doc,favorites:{GAME:['haaland','haaland'],REAL:[]}}))
 assert.throws(()=>personalDocument(undefined));assert.throws(()=>personalDocument({...doc,version:2}))
})
test('explicit imports keep both conflicting lists, preserve remote preferences and are repeatable',()=>{
 const a=emptyPersonalDocument(),b=emptyPersonalDocument();a.workspace.lists=[{id:'one',name:'Existing',players:['a']}];b.workspace.lists=[{id:'one',name:'Local',players:['b']}];a.preferences.locale='en';b.preferences.locale='pt'
 const first=importPersonalDocument(a,b,()=> 'copy-one');assert.equal(first.document.workspace.lists.length,2);assert.equal(first.document.preferences.locale,'en')
 assert.deepEqual(importPersonalDocument(first.document,b,()=> 'copy-one').document,first.document)
 assert.deepEqual(a.workspace.lists[0].players,['a'])
})
