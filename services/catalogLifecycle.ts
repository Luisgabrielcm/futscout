import { randomUUID } from 'node:crypto'
import { compareRosterSnapshots, makeRosterSnapshot, trackingHash, trackingScopeKey, type RosterSnapshot, type TrackingValue } from '../lib/eaRosterTracking'
import { gameRemovalLabel } from '../lib/eaWeeklyCatalog'

type Fields = Record<string, TrackingValue>
export type EvidenceFact = { value: TrackingValue; effectiveAt: string; source: string; url: string; evidenceHash: string; commercialUse: boolean; identityConfirmed: boolean }
export type LifecyclePlayer = {
  eaId: string; playerId: string; slug: string | null; birthDate: string | null
  real: Record<string, EvidenceFact>
}
export type GameRecord = { available: boolean; lastDataSnapshot: string; lastDataVersion: string | null; fields: Fields; nativeHash?: string; native?: Record<string, string | number | null> }
export type EnrichmentKind = 'IDENTITY' | 'NATIVE_PROFILE' | 'REAL' | 'ECONOMICS' | 'ASSETS' | 'NEW_PORTRAIT'
export type RosterIdentityException = { eaId: string; sourceBirthDate: string; canonicalBirthDate: string; evidenceRef: string }
export type LifecycleTask = {
  id: string; eaId: string; scope: string; revision: string; kind: EnrichmentKind; priority: number
  status: 'READY' | 'RUNNING' | 'DONE' | 'RETRY' | 'REVIEW'; attempts: number; nextAt: string
  reservedCredits: number; error: string | null; resultHash: string | null
}
export type LifecycleState = {
  schemaVersion: 1; revision: number
  players: Record<string, LifecyclePlayer>
  streams: Record<string, { head: RosterSnapshot; game: Record<string, GameRecord> }>
  tasks: Record<string, LifecycleTask>
  events: { id: string; eaId: string; scope: string; revision: string; action: string; at: string; fields: string[] }[]
  budget: { limit: number; reserved: number }
  identityExceptions?: RosterIdentityException[]
}
export const emptyLifecycle = (): LifecycleState => ({ schemaVersion: 1, revision: 0, players: {}, streams: {}, tasks: {}, events: [], budget: { limit: 0, reserved: 0 } })
const validTime = (s: string) => Number.isFinite(Date.parse(s)) && new Date(s).toISOString() === s
const safeKey = (s: string) => !['__proto__', 'constructor', 'prototype'].includes(s)
const nativeProfileFields = new Set(['height', 'weight', 'nationality', 'preferredfoot', 'skillmoves', 'weakfootabilitytypecode', 'internationalrep', 'bodytypecode'])

/** Missing values never clear known fields; explicit zero remains an observation, not an absence claim. */
function mergeKnown(old: Fields, incoming: Fields): Fields {
  const out = structuredClone(old)
  for (const [key, value] of Object.entries(incoming)) {
    if (!safeKey(key)) throw Error('LIFECYCLE_UNSAFE_FIELD')
    if (value === null || value === '') { if (!(key in out) && value === null) out[key] = null; continue }
    const prior = out[key]
    out[key] = value && typeof value === 'object' && !Array.isArray(value)
      ? mergeKnown(prior && typeof prior === 'object' && !Array.isArray(prior) ? prior : {}, value) : value
  }
  return out
}
function enqueue(state: LifecycleState, eaId: string, scope: string, revision: string, kind: EnrichmentKind, now: string, priority = 50) {
  const id = trackingHash({ eaId, scope, revision, kind })
  state.tasks[id] ??= { id, eaId, scope, revision, kind, priority, status: 'READY', attempts: 0, nextAt: now, reservedCredits: 0, error: null, resultHash: null }
}

/** Pure local staging reducer. No database, network, migrations, deletion or public publication. */
export function stageLifecycleSnapshot(before: LifecycleState, snapshot: RosterSnapshot,
  identities: { eaId: string; playerId: string; birthDate: string | null; slug?: string }[], now: string,
  options: { bootstrap?: boolean; nativeRows?: Record<string, Record<string, string | number | null>>; identityExceptions?: readonly RosterIdentityException[] } = {}) {
  if (!validTime(now) || makeRosterSnapshot(snapshot).id !== snapshot.id || snapshot.scope.kind !== 'SQUADS' || snapshot.scope.population !== 'MEN' || !/^[1-9]\d{0,9}$/.test(snapshot.rosterVersion ?? '') || snapshot.players.some(p => p.gender !== '0')) throw Error('LIFECYCLE_COMPLETE_NATIVE_MALE_SNAPSHOT_REQUIRED')
  const scope = trackingScopeKey(snapshot.scope), previous = before.streams[scope]
  if (options.bootstrap && previous) throw Error('LIFECYCLE_BOOTSTRAP_ALREADY_INITIALIZED')
  const exceptions = new Map([...(before.identityExceptions ?? []), ...(options.identityExceptions ?? [])].map(e => [e.eaId, e]))
  const equivalent = (id: string, source: string | null, canonical: string | null) => {
    const proof = exceptions.get(id)
    return source === canonical || !!proof && /^[a-f0-9]{64}$/.test(proof.evidenceRef) && source === proof.sourceBirthDate && canonical === proof.canonicalBirthDate
  }
  const previousById = new Map(previous?.head.players.map(p => [p.eaId, p]))
  const anchors = Object.fromEntries(Object.values(before.players).map(p => {
    const prior = previousById.get(p.eaId)?.birthDate
    return [p.eaId, { birthDate: prior && equivalent(p.eaId, prior, p.birthDate) ? prior : p.birthDate, gender: '0' }]
  }))
  const comparison = compareRosterSnapshots(previous?.head ?? null, snapshot, { everSeen: Object.keys(previous?.game ?? {}), anchors })
  if (!comparison.accepted) throw Error('LIFECYCLE_SOURCE_REJECTED:' + comparison.reason)
  if (previous && previous.head.players.length >= 100 && comparison.counts.REMOVED > previous.head.players.length * 0.05) throw Error('LIFECYCLE_ABNORMAL_REMOVALS_REVIEW_REQUIRED')
  if (previous && previous.head.id !== snapshot.id && (!/^\d+$/.test(snapshot.rosterVersion ?? '') || !/^\d+$/.test(previous.head.rosterVersion ?? '') || Number(snapshot.rosterVersion) <= Number(previous.head.rosterVersion))) throw Error('LIFECYCLE_VERSION_ORDER_REQUIRED')
  if (previous?.head.id === snapshot.id) return { state: before, changed: false, review: [] as string[], counts: comparison.counts }
  const state = structuredClone(before), game = state.streams[scope]?.game ?? {}, byId = new Map(snapshot.players.map(p => [p.eaId, p]))
  if (exceptions.size) state.identityExceptions = [...exceptions.values()]
  const owners = new Map<string, typeof identities>()
  const internalOwners = new Map<string, Set<string>>()
  for (const identity of [...Object.values(before.players), ...identities]) {
    const set = internalOwners.get(identity.playerId) ?? new Set<string>(); set.add(identity.eaId); internalOwners.set(identity.playerId, set)
  }
  for (const identity of identities) owners.set(identity.eaId, [...owners.get(identity.eaId) ?? [], identity])
  const review: string[] = []
  for (const change of comparison.changes) {
    const current = byId.get(change.eaId), matches = owners.get(change.eaId) ?? [], existing = state.players[change.eaId]
    if (change.action === 'CONFLICT' || matches.length > 1 || matches.some(p => internalOwners.get(p.playerId)!.size !== 1 || existing && existing.playerId !== p.playerId || current?.birthDate && p.birthDate && !equivalent(change.eaId, current.birthDate, p.birthDate))) {
      review.push(change.eaId); continue
    }
    const raw = options.nativeRows?.[change.eaId]
    const rawHash = raw ? trackingHash(raw) : undefined
    const rawChanged = !!rawHash && rawHash !== game[change.eaId]?.nativeHash
    if (change.action === 'UNCHANGED' && !rawChanged) continue
    if (!existing && !current) continue
    if (!existing) {
      if (!current?.birthDate || !current.fields.name) { review.push(change.eaId); continue }
      // IDs for draft-only new records never pretend to be Production IDs.
      state.players[change.eaId] = { eaId: change.eaId, playerId: matches[0]?.playerId ?? 'draft-' + randomUUID(), slug: matches[0] ? matches[0].slug ?? null : 'ea-' + change.eaId, birthDate: matches[0]?.birthDate ?? current.birthDate, real: {} }
    }
    const prior = game[change.eaId]
    if (current) {
      const native = raw ? Object.fromEntries(Object.entries(raw).filter(([k]) => nativeProfileFields.has(k))) : prior?.native
      game[change.eaId] = { available: true, lastDataSnapshot: snapshot.id, lastDataVersion: snapshot.rosterVersion, fields: mergeKnown(prior?.fields ?? {}, current.fields), ...(native ? { native, nativeHash: (rawHash ?? prior?.nativeHash)! } : {}) }
      // Native core updates and compatibility checks do not wait for external enrichment.
      if (!options.bootstrap) enqueue(state, change.eaId, scope, snapshot.id, 'NATIVE_PROFILE', now, 10)
      if (!options.bootstrap && (!prior || !prior.available)) {
        for (const kind of ['IDENTITY', 'REAL', 'ECONOMICS', 'ASSETS'] as const) enqueue(state, change.eaId, scope, snapshot.id, kind, now)
        // Returners keep their existing portrait; only first registrations may request new ones.
        if (!existing && matches.length === 0) enqueue(state, change.eaId, scope, snapshot.id, 'NEW_PORTRAIT', now, 80)
      }
    } else if (prior) game[change.eaId] = { ...prior, available: false }
    const action = current && prior?.available === false ? 'RETURNED' : change.action === 'UNCHANGED' && rawChanged ? 'UPDATED' : change.action
    state.events.push({ id: trackingHash([scope, snapshot.id, change.eaId]), eaId: change.eaId, scope, revision: snapshot.id, action, at: now, fields: change.fields.map(f => f.field) })
  }
  state.streams[scope] = { head: snapshot, game }; state.revision++
  return { state, changed: true, review, counts: comparison.counts }
}

/** Known identifiers and evidence only. Missing, older and contradictory observations remain reviewable. */
export function stageRealFacts(before: LifecycleState, eaId: string, birthDate: string, facts: Record<string, EvidenceFact>, now: string) {
  const player = before.players[eaId]
  if (!player || player.birthDate !== birthDate || !validTime(now)) throw Error('LIFECYCLE_REAL_IDENTITY_REQUIRED')
  const state = structuredClone(before), review: string[] = [], changed: string[] = []
  const allowed = new Set(['status', 'club', 'loan', 'contract', 'salary', 'marketValue', 'clause', 'statistics'])
  for (const [field, fact] of Object.entries(facts)) {
    const old = player.real[field]
    let urlValid = false
    try { const url = new URL(fact.url); urlValid = url.protocol === 'https:' && !url.username && !url.password } catch { /* invalid evidence */ }
    if (!allowed.has(field) || !fact.identityConfirmed || !fact.commercialUse || !fact.source.trim() || !urlValid || !/^[a-f0-9]{64}$/.test(fact.evidenceHash) || !validTime(fact.effectiveAt) || fact.effectiveAt > now || fact.value === null || fact.value === '') { review.push(field); continue }
    if (old && (fact.effectiveAt < old.effectiveAt || fact.effectiveAt === old.effectiveAt && trackingHash(fact.value) !== trackingHash(old.value))) { review.push(field); continue }
    if (field === 'status' && !['ACTIVE', 'RETIRED', 'FREE_AGENT'].includes(String(fact.value))) { review.push(field); continue }
    if (old && trackingHash(old) === trackingHash(fact)) continue
    state.players[eaId].real[field] = structuredClone(fact); changed.push(field)
  }
  if (changed.length) {
    const revision = trackingHash(facts)
    state.events.push({ id: trackingHash(['REAL', eaId, revision]), eaId, scope: 'REAL', revision, action: 'REAL_OBSERVATION', at: now, fields: changed }); state.revision++
  }
  return { state: changed.length ? state : before, review, changed }
}

/** Daily jobs are prepared, not activated; each day has independent deduplication. */
export function queueDailyReal(before: LifecycleState, now: string) {
  if (!validTime(now)) throw Error('LIFECYCLE_INVALID_TIME')
  const state = structuredClone(before), count = Object.keys(state.tasks).length
  const stillPending = new Set(Object.values(state.tasks).filter(t => t.kind === 'REAL' && t.status !== 'DONE').map(t => t.eaId))
  for (const eaId of Object.keys(state.players)) if (!stillPending.has(eaId)) enqueue(state, eaId, 'REAL', now.slice(0, 10), 'REAL', now, 70)
  if (Object.keys(state.tasks).length === count) return before
  state.revision++; return state
}

/** Reader keeps Real and Game independent; removed profiles retain their last known fields. */
export function readLifecyclePlayer(state: LifecycleState, eaId: string, scope: string, locale: 'pt' | 'en') {
  const player = state.players[eaId], stream = state.streams[scope], game = stream?.game[eaId]
  const removalLabel = game && !game.available ? gameRemovalLabel(locale).replace('FC 27', 'FC ' + stream.head.scope.edition.slice(2)) : null
  return player ? { ...player, game: game ? { ...game, removalLabel } : null } : null
}
