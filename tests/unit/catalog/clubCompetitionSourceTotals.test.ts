import test from 'node:test'
import assert from 'node:assert/strict'
import {competitionFixture} from '../../fixtures/clubCompetition'
import {prepareCompetitionPublication} from '../../../lib/clubCompetitionPublication'
import {validateCompetitionSourceTotals} from '../../../lib/clubCompetitionSourceTotals'
function source(){const input=competitionFixture(),row=input.standings.response[0].league.standings[0][0];Object.assign(row,{points:-4,goalsDiff:0,all:{played:0,win:0,draw:0,lose:0,goals:{for:0,against:0}}});return input}
test('complete source totals preserve reported points and input bytes without forcing a points formula',()=>{const bundle=prepareCompetitionPublication(source()),before=JSON.stringify(bundle);assert(validateCompetitionSourceTotals(bundle));assert.equal(JSON.stringify(bundle),before)})
test('a source table/result mismatch is retained for review',()=>{const input=source();input.standings.response[0].league.standings[0][0].all.played=1;input.standings.response[0].league.standings[0][0].all.win=1;assert.throws(()=>validateCompetitionSourceTotals(prepareCompetitionPublication(input)),/TOTALS_CHANGED/)})
test('unreviewed multiple phases and forged finality do not bypass validation',()=>{const input=source();input.standings.response[0].league.standings.push(input.standings.response[0].league.standings[0].map(r=>({...r,group:'Other phase'})));assert.throws(()=>validateCompetitionSourceTotals(prepareCompetitionPublication(input)),/FORMAT_REVIEW_REQUIRED/);const bundle=prepareCompetitionPublication(source());bundle.plan.finality='VERIFIED_FINAL_V1';assert.throws(()=>validateCompetitionSourceTotals(bundle),/FINALITY_UNVERIFIED/)})
