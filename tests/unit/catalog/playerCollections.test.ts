import assert from 'node:assert/strict'
import test from 'node:test'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { collectionPlayer } from '../../../lib/playerCollection'
import * as playStyleSnapshot from '../../../lib/playStyleSnapshot'
import { catalogPlayer } from '../../fixtures/catalogPlayer'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import { readFileSync } from 'node:fs'

// This is a public rendering fixture, not a native snapshot/import test. The
// synthetic identity has no native profile; never load private player data.
const {mapDatabasePlayer}=loadCatalogModule<typeof import('../../../mappers/mapDatabasePlayer')>('mappers/mapDatabasePlayer.ts',{
  '../lib/nativeFc27Profile.server':{nativeProfile:()=>null},'../lib/playStyleSnapshot':playStyleSnapshot,
})
const player = mapDatabasePlayer(catalogPlayer({ name: 'Synthetic Player', imageUrl: '/test-player.png' }))

test('presentation accepts both catalog and selection contracts without losing contextual club, photo or economics', () => {
  const row = collectionPlayer(player)
  assert.equal(row.image, player.image)
  assert.equal(row.marketValue, player.marketValue)
  const selected = { ...player, club: 'Verified club', clubSlug: 'verified-club', clubImageUrl: '/club.png',
    transferContext: 'REAL' as const, attributes: null, valueTrend: null }
  const normalized = collectionPlayer(selected)
  assert.equal(normalized.club?.slug, 'verified-club')
  assert.equal(normalized.club?.imageUrl, '/club.png')
  assert.equal(normalized.transferContext, 'REAL')
  assert.equal(selected.club, 'Verified club')
})

for (const locale of ['pt', 'en'] as const) {
  test(`${locale}: comparison results preserve photos and selection links in cards and list`, () => {
    const { default: Picker } = loadCatalogModule<typeof import('../../../app/components/PlayerPickerResults')>('app/components/PlayerPickerResults.tsx', {})
    const tree = Picker({ locale, context: 'GAME', players: [player], href: p => `/${locale}/comparar?players=${p.slug}` })
    const props = tree.props as { cards: React.ReactNode; list: React.ReactNode }
    for (const content of [props.cards, props.list]) {
      const html = renderToStaticMarkup(content)
      assert.match(html, /test-player\.png/)
      assert.match(html, new RegExp(`/${locale}/comparar\\?players=fixture-player`))
      assert.equal((html.match(/Synthetic Player/g) ?? []).length, 2) // alt plus visible name
      assert.doesNotMatch(html, /<a[^>]*>[\s\S]*<a/)
    }
  })
  test(`${locale}: shared collections keep the exact same identities and URL context in both views`, () => {
    const { default: Collection } = loadCatalogModule<typeof import('../../../app/components/PlayerCollection')>('app/components/PlayerCollection.tsx', { 'server-only': {} })
    const tree = Collection({ locale, players: [player], catalog: 'membershipContext=GAME&squad=1352&favoriteList=targets' })
    const props = tree.props as { cards: React.ReactElement<{ players: { id: string }[] }>; list: React.ReactElement<{ players: { id: string }[]; catalogContext: string; sortable: boolean }> }
    assert.deepEqual(props.cards.props.players.map(p => p.id), props.list.props.players.map(p => p.id))
    assert.equal(props.list.props.catalogContext, 'membershipContext=GAME&squad=1352&favoriteList=targets')
    assert.equal(props.list.props.sortable, false) // a national squad cannot silently navigate into the whole catalog
  })
}

test('view preference propagates across already mounted collections without touching favorites or lists', () => {
  const storage = new Map<string, string>([['favorites', '["preserved"]']])
  const slots = new Map<string, unknown[]>(); let active = '', cursor = 0
  const { default: Views } = loadCatalogModule<typeof import('../../../app/components/CatalogViews')>('app/components/CatalogViews.tsx', {
    react: { useState: (initial: unknown) => { const state = slots.get(active)!; const i = cursor++; if (!(i in state)) state[i] = initial; return [state[i], (next: unknown) => { state[i] = next }] },
      useSyncExternalStore: (_: unknown, snapshot: () => string) => snapshot() }, './useHydrationReady': { useHydrationReady: () => true },
  }, { localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) },
    window: { dispatchEvent() {} }, Event: class {} })
  const render = (id: string) => { active = id; cursor = 0; if (!slots.has(id)) slots.set(id, []); return Views({ locale: 'pt', cards: React.createElement('span', null, 'Cards'), list: React.createElement('table') }) }
  const buttons = (tree: React.ReactElement) => {
    const children = (tree.props as { children: React.ReactElement[] }).children
    return ((children[0].props as { children: React.ReactElement[] }).children).slice(0, 2)
  }
  const toggle = (id: string, index: number) => ((buttons(render(id))[index].props as { onClick: () => void }).onClick)()
  render('country'); render('favorites')
  toggle('country', 1)
  assert.equal((buttons(render('favorites'))[1].props as { 'aria-pressed': boolean })['aria-pressed'], true)
  toggle('favorites', 0)
  assert.equal((buttons(render('country'))[0].props as { 'aria-pressed': boolean })['aria-pressed'], true)
  assert.equal(storage.get('favorites'), '["preserved"]')
})

test('national team header keeps identity and navigation but removes only the requested paragraph', () => {
  const source = readFileSync('app/[locale]/confederacoes/[confederation]/[team]/page.tsx', 'utf8')
  assert.doesNotMatch(source, /text\(locale, 'rosterNotice'\)/)
  assert.match(source, /text\(locale, 'allCountries'\)/)
  assert.match(source, /getGameConfederationCallup/)
  assert.match(source, /partialNotice/)
})
