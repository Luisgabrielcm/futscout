import {test} from 'node:test'
import assert from 'node:assert/strict'
import {metricPeriod} from '../../../lib/accounts/metricPeriods'
test('metric presets use UTC across month/year boundaries and reject invented periods',()=>{
 const now=new Date('2027-01-01T03:00:00Z');assert.equal(metricPeriod('yesterday',now).start.toISOString(),'2026-12-31T00:00:00.000Z');assert.equal(metricPeriod('today',now).start.toISOString(),'2027-01-01T00:00:00.000Z');assert.equal(metricPeriod('7d',now).start.toISOString(),'2026-12-25T03:00:00.000Z');assert.equal(metricPeriod('month',now).end,now);assert.equal(metricPeriod('year',now).start.toISOString(),'2027-01-01T00:00:00.000Z');assert.throws(()=>metricPeriod('all-time',now))
})
