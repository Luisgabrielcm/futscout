import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as model from '../../../lib/gameNationalDirectory'
import { eaLeagueDirectoryEvidence } from '../../../lib/eaLeagueDirectory'
import type { SelectedEaCatalog } from '../../../lib/selectedEaCatalog.server'
import * as params from '../../../lib/playerCatalogParams'
import { nationalityHref } from '../../../lib/connectedNavigation'
import { createScoutWorkspace, parseWorkspace, resumeWorkspaceArea, workspaceRoute } from '../../../lib/scoutWorkspace'
import { switchLanguageHref } from '../../../lib/i18n/config'
import { confederationText } from '../../../lib/i18n/gameConfederations'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'

function player(playerId: string, teams: { eaTeamId: string; name: string; shirt: number | null }[] | undefined = [{ eaTeamId: '1335', name: 'France', shirt: 10 }]) {
  return { playerId, birthDate: '2000-01-01', lastVersion: '1202', available: true, gameNationalTeams: teams } as SelectedEaCatalog['players'][string]
}
function selection(players: SelectedEaCatalog['players'] = { '10': player('one') }): SelectedEaCatalog {
  return { ...eaLeagueDirectoryEvidence, schemaVersion: 1, players }
}
test('presence is edition, version, snapshot and source bound; unknown sources never reuse old teams', () => {
  assert.equal(model.gameNationalDirectory(null).available, false)
  for (const key of ['edition', 'version', 'snapshotId', 'sourceSha256']) {
    assert.deepEqual(model.gameNationalDirectory({ ...selection(), [key]: 'different' }).teams, [])
  }
})
test('51 unique native male selection IDs are grouped by association; no nationality establishes a membership', () => {
  const d = model.gameNationalDirectory(selection())
  assert.equal(d.teams.length, 51); assert.equal(new Set(d.teams.map(t => t.eaTeamId)).size, 51)
  assert(d.teams.every(t => /^\d+$/.test(t.eaTeamId) && t.nativeCount === 26 && t.countryKey))
  const counts = Object.fromEntries(model.GAME_CONFEDERATIONS.map(c => [c.slug, d.teams.filter(t => t.confederation === c.slug).length]))
  assert.deepEqual(counts, { uefa: 27, conmebol: 8, concacaf: 2, caf: 5, afc: 8, ofc: 1 })
  assert.equal(d.teams.find(t => t.eaTeamId === '1335')?.confirmedCount, 1)
  assert.equal(d.teams.find(t => t.eaTeamId === '1370')?.confirmedCount, 0)
  assert(!d.teams.some(t => t.eaTeamId === '111596'))
})
test('only current explicit personal memberships count, independently of nationality', () => {
  const ordinary = { ...player('not-called', []), gameNationality: 'France' }
  const called = { ...player('called'), gameNationality: 'England' }
  const s = selection({ '10': ordinary, '11': called })
  assert.deepEqual(model.gameNationalMemberIds(s, '1335'), ['called'])
  assert.deepEqual(model.gameNationalMemberIds(s, '1318'), [])
})
test('ambiguous, renamed, unknown, archived and stale memberships fail closed', () => {
  const france = { eaTeamId: '1335', name: 'France', shirt: 10 }
  const s = selection({
    '10': player('ambiguous', [france, { eaTeamId: '1318', name: 'England', shirt: 9 }]),
    '11': player('duplicate', [france, france]), '12': player('renamed', [{ ...france, name: 'Different identity' }]),
    '13': player('unknown', [{ ...france, eaTeamId: '999999' }]),
    '14': { ...player('archived'), available: false }, '15': { ...player('stale'), lastVersion: '1199' },
    '16': { ...player('missing'), gameNationalTeams: undefined },
  })
  assert.deepEqual(model.gameNationalMemberIds(s, '1335'), [])
  assert.equal(model.gameNationalDirectory(s).teams.find(t => t.eaTeamId === '1335')?.confirmedCount, 0)
})
test('two EA identities cannot silently count the same person; returned IDs cannot mutate the cached index', () => {
  assert.deepEqual(model.gameNationalMemberIds(selection({ '10': player('same'), '11': player('same') }), '1335'), [])
  const s = selection(), ids = model.gameNationalMemberIds(s, '1335'); ids.push('unproved')
  assert.deepEqual(model.gameNationalMemberIds(s, '1335'), ['one'])
})
test('availability is complete only when both source and public coverage agree; a filter is not a missing call-up', () => {
  assert.equal(model.gameCallupStatus(26, 26, 26), 'COMPLETE')
  assert.equal(model.gameCallupStatus(26, 26, 23), 'PARTIAL')
  assert.equal(model.gameCallupStatus(26, 23, 23), 'PARTIAL')
  assert.equal(model.gameCallupStatus(26, 26, 0), 'UNAVAILABLE')
})
test('PT/EN team identity links are distinct from the all-nationalities directory', () => {
  assert.equal(confederationText('pt', 'team'), 'Seleção no Game')
  assert.equal(confederationText('en', 'team'), 'In-game national team')
  const france = model.gameNationalDirectory(selection()).teams.find(t => t.eaTeamId === '1335')!
  assert.equal(model.gameNationalTeamHref('pt', france), '/pt/confederacoes/uefa/1335')
  assert.equal(model.gameNationalTeamHref('en', france), '/en/confederacoes/uefa/1335')
  assert.notEqual(model.gameNationalTeamHref('pt', france), nationalityHref('pt', france.name, 'GAME'))
  assert.equal(model.filterGameNationalTeams([france], 'França', 'pt').length, 1)
  assert.equal(model.filterGameNationalTeams([france], 'France', 'en').length, 1)
  assert.equal(model.filterGameNationalTeams([france], 'Argentina', 'en').length, 0)
})
test('deep Game navigation preserves filters and language while leaving independent Real preferences intact', () => {
  let raw: string | undefined
  const workspace = createScoutWorkspace(() => ({ getItem: () => raw ?? null, setItem: (_k, v) => { raw = v } }))
  workspace.visit('/pt/jogadores?membershipContext=REAL&search=Silva&sort=wage-desc&page=2')
  const before = resumeWorkspaceArea(parseWorkspace(workspace.snapshot()), '/jogadores')
  const path = '/pt/confederacoes/uefa/1335?search=Kylian&position=ATA&sort=age-desc&page=2&membershipContext=REAL'
  const route = workspaceRoute(path)!
  assert.equal(route.context, 'GAME'); assert.equal(route.area, '/confederacoes')
  workspace.visit(path)
  const state = parseWorkspace(workspace.snapshot())
  assert(resumeWorkspaceArea(state, '/confederacoes').includes('/uefa/1335?'))
  assert(resumeWorkspaceArea(state, '/confederacoes').includes('position=ATA'))
  assert.equal(resumeWorkspaceArea({ ...state, context: 'REAL' }, '/jogadores'), before)
  assert.equal(switchLanguageHref('en', '/pt/confederacoes/uefa/1335', '?page=2&position=ATA'), '/en/confederacoes/uefa/1335?page=2&position=ATA')
  assert.equal(workspaceRoute('/confederacoes/uefa/1335/extra'), null)
})
function service(filtered = false) {
  const s = selection(), calls: { input: Record<string, unknown>; scope: { playerIds: string[]; skipEconomics?: boolean } }[] = [], reads: unknown[][] = []
  const svc = loadCatalogModule<typeof import('../../../services/gameConfederations.server')>('services/gameConfederations.server.ts', {
    'server-only': {}, react: { cache: (fn: unknown) => fn }, '../lib/selectedEaCatalog.server': { selectedEaCatalog: () => s },
    '../lib/gameNationalDirectory': model, '../lib/playerCatalogParams': params,
    './nationalRepresentationCatalog.server': { getGameNationalRoster: async (...args: unknown[]) => { reads.push(args); return { name: 'France', playerIds: ['one', 'unproved'] } } },
    './playerService': { getPlayers: async (input: Record<string, unknown>, scope: { playerIds: string[]; skipEconomics?: boolean }) => { calls.push({ input, scope }); return { players: [], total: filtered && !scope.skipEconomics ? 0 : 1, page: input.page ?? 1, pageSize: 24, totalPages: 1 } } },
  })
  return { svc, calls, reads }
}
test('shared roster reader uses the native-only option and exact person IDs; Real and foreign-team inputs cannot widen scope', async () => {
  const f = service(), r = await f.svc.getGameConfederationCallup('uefa', '1335', { membershipContext: 'REAL', nationalTeam: '1318', page: '2', sort: 'age-desc' }, 'pt')
  assert(r); assert.equal(r.status, 'PARTIAL'); assert.equal(f.calls.length, 1)
  assert.deepEqual(JSON.parse(JSON.stringify(f.reads[0])), ['1335', 'fr', true])
  assert.deepEqual([...f.calls[0].scope.playerIds], ['one'])
  assert.equal(f.calls[0].input.membershipContext, 'GAME'); assert.equal(f.calls[0].input.economicContext, 'GAME')
  assert.equal(f.calls[0].input.nationalTeam, '1335'); assert.equal(f.calls[0].input.page, 2)
  assert.equal(await f.svc.getGameConfederationCallup('afc', '1335', {}, 'en'), null)
  assert.equal(f.calls.length, 1)
})
test('search denominators remain separate from total public availability', async () => {
  const f = service(true), r = await f.svc.getGameConfederationCallup('uefa', '1335', { search: 'No result', position: 'GOL' }, 'en')
  assert(r); assert.equal(r.roster.total, 0); assert.equal(r.available, 1); assert.equal(r.status, 'PARTIAL')
  assert.equal(f.calls.length, 2); assert.equal(f.calls[1].scope.skipEconomics, true)
  assert.equal(f.calls[1].input.search, undefined); assert.equal(f.calls[1].input.position, undefined)
  assert.deepEqual([...f.calls[1].scope.playerIds], ['one'])
})
test('native-only mode never falls back to legacy memberships when current coverage is incomplete', async () => {
  const s = selection({ '10': player('native'), '11': { ...player('unknown'), gameNationalTeams: undefined } })
  let legacyReads = 0
  const reader = loadCatalogModule<typeof import('../../../services/nationalRepresentationCatalog.server')>('services/nationalRepresentationCatalog.server.ts', {
    'server-only': {}, react: { cache: (fn: unknown) => fn },
    '../lib/prisma': { prisma: { $queryRaw: async () => { legacyReads++; return [{ id: 'legacy', eaId: '12', name: 'France' }] } } },
    '../lib/selectedEaCatalog.server': { selectedEaCatalog: () => s },
    '../lib/jointTransferContexts': { jointReadConfiguration: () => false },
    '../lib/realStatistics': { projectRealStatistics: () => [] },
    '../lib/realStatisticDigest.server': { verifyRealStatisticEvidence: () => false },
    '../lib/playerTeamEvidence': { documentedRealNationalRepresentation: () => ({}), seniorNationalCompetitionIds: [] },
    '../lib/openFootballNational2026.json': { entries: {} },
    './jointNationalTeams.server': { jointNationalMembershipCte: () => '' },
  })
  assert.deepEqual([...(await reader.getGameNationalRoster('1335', 'fr', true))!.playerIds], ['native'])
  assert.equal(legacyReads, 0)
  assert.equal(await reader.getGameNationalRoster('1318', 'gb-eng', true), null)
  assert.equal(legacyReads, 0)
  assert((await reader.getGameNationalRoster('1335', 'fr'))!.playerIds.includes('legacy'))
  assert.equal(legacyReads, 1)
})
test('PT/EN selection cards expose only public counts/links and an explicit catalog availability notice', () => {
  const component = loadCatalogModule<typeof import('../../../app/components/GameConfederations')>('app/components/GameConfederations.tsx', {
    '../../lib/gameNationalDirectory': model,
    './CountryFlag': { __esModule: true, default: ({ country }: { country: string }) => createElement('span', null, country) },
    'next/link': { __esModule: true, default: ({ children, prefetch: _prefetch, ...props }: { children: ReactNode; prefetch?: boolean }) => { void _prefetch; return createElement('a', props, children) } },
  })
  const team = model.gameNationalDirectory(selection()).teams.find(t => t.eaTeamId === '1335')!
  for (const locale of ['pt', 'en'] as const) {
    const html = renderToStaticMarkup(createElement(component.GameNationalTeamCard, { locale, team }))
    assert(html.includes(`/${locale}/confederacoes/uefa/1335`)); assert(html.includes('1/26'))
    assert(html.includes(locale === 'pt' ? 'Convocação parcial' : 'Partial call-up'))
    assert(html.includes(locale === 'pt' ? 'A disponibilidade no catálogo' : 'Catalog availability'))
    assert(!html.includes('sourceSha256')); assert(!html.includes('playerIds')); assert(!html.includes('/selecoes/'))
  }
})

test('PT/EN national teams and confederations have an explicit return link without linking the root back to itself', () => {
  const { GameConfederationBreadcrumb } = loadCatalogModule<typeof import('../../../app/components/GameConfederations')>('app/components/GameConfederations.tsx', {
    '../../lib/gameNationalDirectory': model,
  })
  for (const locale of ['pt', 'en'] as const) {
    const label = locale === 'pt' ? 'Voltar para Confederações' : 'Back to Confederations'
    const html = renderToStaticMarkup(createElement(GameConfederationBreadcrumb, { locale, confederation: 'CONMEBOL' }))
    assert.match(html, new RegExp(`class="uiButton uiButtonSecondary" href="/${locale}/confederacoes"`))
    assert(html.includes(label))
    assert(html.includes(`/${locale}/confederacoes/conmebol`))
    const root = renderToStaticMarkup(createElement(GameConfederationBreadcrumb, { locale }))
    assert(!root.includes(label))
  }
})
