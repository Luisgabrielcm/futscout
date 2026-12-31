import {test} from 'node:test'
import assert from 'node:assert/strict'
import {accountEmail} from '../../../lib/accounts/email'
test('transactional mail is translated, first-party and contains no remote tracking',()=>{
 for(const locale of ['pt','en'] as const){const mail=accountEmail('FutScout — redefinir senha / reset password','https://auth.test/api/account/recovery?token=fixture&other=1',locale,'https://auth.test');assert.match(mail.subject,locale==='en'?/Reset password/:/Redefinir senha/);assert.match(mail.html,/&amp;other=1/);assert.doesNotMatch(mail.html,/<img|<script|google-analytics/);assert.match(mail.text,/token=fixture/)}
 for(const url of ['https://external.test/token','javascript:alert(1)','https://user:password@auth.test/token'])assert.throws(()=>accountEmail('verify',url,'pt','https://auth.test'))
})
