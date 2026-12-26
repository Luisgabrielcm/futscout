import assert from 'node:assert/strict'
import test from 'node:test'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import { competitionFixture } from '../../fixtures/clubCompetition'
import { prepareCompetitionPublication } from '../../../lib/clubCompetitionPublication'
import { readFixtureSnapshot, readStandingsSnapshot } from '../../../lib/clubCompetitionSnapshot'
import * as integrity from '../../../lib/clubCompetitionIntegrity'
import { immutableReadCache } from '../../../lib/immutableReadCache'

function fixture(change = false) {
  const input = competitionFixture()
  Object.assign(input.standings.response[0].league.standings[0][0], { description: 'Promotion - Champions League (League phase)' })
  const bundle = prepareCompetitionPublication(input)
  const { plan } = bundle
  const groups = readStandingsSnapshot(bundle.standings,39,2026,33)!
  const old = groups.map(group => ({ ...group, rows: group.rows.map(row => { const fields = { ...row }; delete fields.description; return fields }) }))
  let reads = 0
  const tx = {
    $queryRaw: async () => [{ publicationId: `cp-${plan.contentHash}`, revision: 1,
      club: { ...plan.clubs[0], externalId:'33', leagueId:plan.leagueId, eaImportVisibility:'PUBLIC' },
      league: { id:plan.leagueId, country:plan.leagueCountry }, identities:['39'] }],
    leagueStandingsSnapshot: { findUnique: async () => { reads++; return { publishedAt: new Date(), leagueId:plan.leagueId,
      providerLeagueId:39, season:2026, provider:'API_FOOTBALL', contentHash:plan.standingsHash,
      payload: change ? { corrupted:true } : bundle.standings } } },
  }
  const reader = loadCatalogModule<typeof import('../../../services/clubCompetitionProjection')>('services/clubCompetitionProjection.ts', {
    '../lib/clubCompetitionIntegrity': integrity,
    '../lib/immutableReadCache': { immutableReadCache },
    '../lib/clubCompetitionSnapshot': { readStandingsSnapshot, readFixtureSnapshot },
    '../lib/clubHistoricalCompetition': { competitionSourceIdentityEntity:(id:string)=>id, competitionEditionLabel:()=> '2026/27' },
    '../lib/clubCompetitionIdentity': { competitionIdentityByRef:()=>null, sameCompetitionClub:()=>true },
    './indexedClubProjection': { readIndexedClubProjection: async () => ({plan,groups:old,fixtures:[]}) },
  })
  return { tx, reader, plan, reads:()=>reads }
}
test('old immutable projection recovers explicit description from its authenticated snapshot without writes', async () => {
  const { tx, reader, plan, reads } = fixture()
  const result = await reader.readPublishedClubCompetition(tx as never,plan.leagueId,plan.clubs[0].id,33,new Date('2026-12-15T12:00:00Z'))
  assert.equal(result?.groups[0].rows[0].description,'Promotion - Champions League (League phase)')
  assert.equal(result?.groups[0].rows[0].points,-1)
  await reader.readPublishedClubCompetition(tx as never,plan.leagueId,plan.clubs[0].id,33,new Date('2026-12-15T12:00:00Z'))
  assert.equal(reads(),1)
})
test('a changed source fails closed instead of attaching inferred or unverified zones', async () => {
  const { tx, reader, plan } = fixture(true)
  await assert.rejects(reader.readPublishedClubCompetition(tx as never,plan.leagueId,plan.clubs[0].id,33,new Date('2026-12-15T12:00:00Z')),/CLUB_STANDINGS_SOURCE_CHANGED/)
})
