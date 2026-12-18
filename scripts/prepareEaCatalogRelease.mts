import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { nativeTable, nativeWeeklySnapshot, type NativeInput, type CatalogueIdentity } from '../lib/eaWeeklyCatalog'
import { trackingHash, trackingScopeKey } from '../lib/eaRosterTracking'
import { EA_OUTFIELD_ATTRIBUTE_FIELDS, keeperRosterAttributes, outfieldRosterAttributes } from '../lib/eaRosterAttributeAdapter'
import { emptyLifecycle, stageLifecycleSnapshot, type LifecycleState, type RosterIdentityException } from '../services/catalogLifecycle'
import { mutateLifecycle, readLifecycleState } from '../services/catalogLifecycleStore'
import { calculateAccelerateConsensus } from '../lib/accelerate1199'
import { officialGameClubAsset, officialGamePortrait, officialGameFlag } from '../lib/officialGameVisuals'
import { recoveredRealPortrait } from '../lib/gamePortraitRecovery'
import bodyTypes from '../lib/bodyTypes1199.json'
import { readSelectedEaCatalog, type SelectedEaCatalog, type SelectedEaRow } from '../lib/selectedEaCatalog.server'
import { preserveNativeEconomics, reviewedCareerMoney } from '../lib/eaNativeEconomicContinuity'
import type { PlayerPosition } from '../types/player'
import { publishRedStarReceipt } from '../services/redStarReceipt'
import { gameTraitFlags } from '../lib/gameTraitFlags'
import { isNativeRepresentativeTeam, projectNativeGameContext } from '../lib/eaNativeGameContext'
import { compareNativeTables } from '../lib/eaNativeStructuralDiff.mjs'
import { applyReviewedPreliminaryBatch, samePreliminaryPricingInputs, type ReviewedPreliminaryBatch } from '../lib/preliminaryMarket'

const sha256 = (value: Buffer | string) => createHash('sha256').update(value).digest('hex')
const read = async <T,>(file: string): Promise<T> => JSON.parse((await fs.readFile(file, 'utf8')).replace(/^\uFEFF/, ''))
const positionCodes: Readonly<Record<number, PlayerPosition>> = {
  0: 'GOL', 2: 'LD', 3: 'LD', 4: 'ZAG', 5: 'ZAG', 6: 'ZAG', 7: 'LE', 8: 'LE',
  9: 'VOL', 10: 'VOL', 11: 'VOL', 12: 'MD', 13: 'MC', 14: 'MC', 15: 'MC', 16: 'ME',
  17: 'MEI', 18: 'MEI', 19: 'MEI', 20: 'SA', 21: 'SA', 22: 'SA', 23: 'PD', 24: 'ATA', 25: 'ATA', 26: 'ATA', 27: 'PE'
}
const bounded = (value: unknown, min: number, max: number) =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : null

type Identity = CatalogueIdentity & { name: string; nationality?: string; club?: { id: string; eaId: string } }
type RoleReceipt = { edition: string; rosterVersion: string; sourceSha256: string; rows: { eaId: string; identityException?: Omit<RosterIdentityException, 'eaId'> }[] }
type RatingsRow = { id: number; firstName: string; lastName: string; commonName: string | null; birthdate: string; gender: { id: number }; team: { id: number }; nationality?: { id: number; label: string }; avatarUrl?: string }
const normalizeName = (name: unknown) => String(name ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const ratingsBirth = (date: string) => {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s/.exec(date)
  return match ? [match[3], match[1].padStart(2, '0'), match[2].padStart(2, '0')].join('-') : null
}

async function cachedRatings(directory?: string) {
  const rows = new Map<string, { row: RatingsRow; url: string; hash: string }>()
  if (!directory) return rows
  const duplicates = new Set<string>()
  const files = await fs.readdir(directory).catch(error => { if (error.code === 'ENOENT') return []; throw error })
  for (const file of files.sort()) {
    if (!/^men-\d+\.private\.json$/.test(file)) continue
    const page = await read<{ url: string; httpStatus: number; ratingDetails: { items: RatingsRow[] } }>(path.join(directory, file))
    const url = new URL(page.url)
    if (page.httpStatus !== 200 || url.origin !== 'https://www.ea.com' || url.pathname !== '/games/ea-sports-fc/ratings') throw Error('EA_RATINGS_CACHE_SOURCE')
    for (const row of page.ratingDetails.items) {
      if (row.gender?.id !== 0 || !Number.isSafeInteger(row.id) || !ratingsBirth(row.birthdate)) continue
      const id = String(row.id)
      if (rows.has(id)) duplicates.add(id)
      rows.set(id, { row, url: url.href, hash: trackingHash({ url: url.href, row }) })
    }
  }
  for (const id of duplicates) rows.delete(id)
  return rows
}

async function main() {
  const [root, output, exceptionFile, exceptionHash, ratingsDirectory, mode] = process.argv.slice(2)
  if (!root || !output || !exceptionFile || !/^[a-f0-9]{64}$/.test(exceptionHash ?? '')) throw Error('EA_RELEASE_INPUTS_REQUIRED')
  const [before, current, identities, exceptionBytes] = await Promise.all([
    read<NativeInput>(path.join(root, 'baseline-input.private.json')),
    read<NativeInput>(path.join(root, 'current-input.private.json')),
    read<Identity[]>(path.join(root, 'catalogue-identities.private.json')),
    fs.readFile(exceptionFile)
  ])
  if (before.schemaHash !== current.schemaHash || sha256(exceptionBytes) !== exceptionHash) throw Error('EA_RELEASE_EVIDENCE_BINDING')
  const receipt = JSON.parse(exceptionBytes.toString()) as RoleReceipt
  if (receipt.edition !== 'FC27' || receipt.rosterVersion !== before.version || receipt.sourceSha256 !== before.sha256) throw Error('EA_RELEASE_EXCEPTION_SOURCE')
  const identityExceptions = receipt.rows.flatMap(r => r.identityException ? [{ eaId: r.eaId, ...r.identityException }] : [])
  const raw = (input: NativeInput) => Object.fromEntries(nativeTable(input, 'players').filter(r => r.gender === 0).map(r => [String(r.playerid), r]))
  const oldRows = raw(before), newRows = raw(current), baseline = nativeWeeklySnapshot(before), snapshot = nativeWeeklySnapshot(current)
  const nativeFieldChanges = compareNativeTables(before, current).changedPlayers
  const byIdentity = new Map(identities.map(row => [row.eaId, row]))
  const oldPlayers = new Map(baseline.players.map(row => [row.eaId, row]))
  const newPlayers = new Map(snapshot.players.map(row => [row.eaId, row]))
  const ratings = await cachedRatings(ratingsDirectory)
  const corroborations = new Map<string, { url: string; hash: string; portrait: string | null; nationality: string | null }>()
  for (const [eaId, source] of ratings) {
    const currentPlayer = newPlayers.get(eaId), previousPlayer = oldPlayers.get(eaId), identity = byIdentity.get(eaId)
    if (!currentPlayer?.birthDate || previousPlayer && previousPlayer.birthDate !== currentPlayer.birthDate) continue
    const row = source.row
    const aliases = new Set([normalizeName(row.commonName), normalizeName(`${row.firstName} ${row.lastName}`)].filter(Boolean))
    const memberships = currentPlayer.fields.club as { eaTeamId: number }[]
    const birth = ratingsBirth(row.birthdate)
    if (!aliases.has(normalizeName(currentPlayer.fields.name)) || !memberships.some(club => club.eaTeamId === row.team?.id)) continue
    if (identity?.birthDate && identity.birthDate !== currentPlayer.birthDate && !identityExceptions.some(e => e.eaId === eaId) &&
        aliases.has(normalizeName(identity.name)) && (birth === identity.birthDate || birth === currentPlayer.birthDate)) {
      identityExceptions.push({ eaId, canonicalBirthDate: identity.birthDate, sourceBirthDate: currentPlayer.birthDate, evidenceRef: source.hash })
    }
    if (birth === currentPlayer.birthDate && !identity) {
      const portrait = row.avatarUrl && new RegExp('^https://ratings-images-prod\\.pulse\\.ea\\.com/FC\\d{2}/full/player-portraits/p' + eaId + '\\.png(?:\\?padding=0\\.7)?$').test(row.avatarUrl) ? row.avatarUrl : null
      corroborations.set(eaId, { url: source.url, hash: source.hash, portrait, nationality: row.nationality?.label ?? null })
    }
  }
  const now = snapshot.detectedAt
  const scope = trackingScopeKey(snapshot.scope)
  const lifecycle = path.join(root, 'lifecycle')
  const staged: { state: LifecycleState; review: string[]; baselineReview: string[] } = mode === '--incremental' ? await (async () => {
    const local = await readLifecycleState(lifecycle)
    const worker = await read<{ lifecycle: { snapshotId: string; revision: number; identityReview: string[] } }>(path.join(root, 'receipt.json'))
    if (worker.lifecycle.snapshotId !== snapshot.id || worker.lifecycle.revision !== local.revision || local.streams[scope]?.head.id !== snapshot.id)
      throw Error('EA_RELEASE_INCREMENTAL_CHECKPOINT_MISMATCH')
    return { state: local, review: worker.lifecycle.identityReview, baselineReview: [] }
  })() : (() => {
    const first = stageLifecycleSnapshot(emptyLifecycle(), baseline, identities, now, { bootstrap: true, nativeRows: oldRows, identityExceptions })
    const result = stageLifecycleSnapshot(first.state, snapshot, identities, now, { nativeRows: newRows, identityExceptions, nativeFieldChanges })
    return { state: result.state, review: result.review, baselineReview: first.review }
  })()
  const stream = staged.state.streams[scope]
  const expected = await read<{ identityReview: string[] }>(path.join(root, 'lifecycle-rehearsal-v2/receipt.json'))
    .catch(error => { if (error.code === 'ENOENT') return { identityReview: [] as string[] }; throw error })
  const continuedReview = new Set(staged.review)
  const review = [...new Set([...expected.identityReview, ...staged.review, ...staged.baselineReview])].map(eaId => ({
    eaId, name: newPlayers.get(eaId)?.fields.name ?? oldPlayers.get(eaId)?.fields.name ?? byIdentity.get(eaId)?.name,
    previousBirthDate: oldPlayers.get(eaId)?.birthDate ?? null, currentBirthDate: newPlayers.get(eaId)?.birthDate ?? null,
    catalogueBirthDate: byIdentity.get(eaId)?.birthDate ?? null,
    decision: continuedReview.has(eaId) || !stream.game[eaId] ? 'REVIEW' : 'RESOLVED',
    evidenceRef: identityExceptions.find(e => e.eaId === eaId && e.canonicalBirthDate === byIdentity.get(eaId)?.birthDate &&
      e.sourceBirthDate === (newPlayers.get(eaId) ?? oldPlayers.get(eaId))?.birthDate)?.evidenceRef ?? null
  }))
  const retained = new Set(review.filter(item => item.decision === 'REVIEW').map(item => item.eaId))

  const ordinaryClubs = (input: NativeInput) => {
    const excluded = new Set([111, 382, 383, 2000, 2028, 2092, 2240, 2255, 2260, 2261, 2262, 2263])
    const leagues = new Set(nativeTable(input, 'leagues').filter(r => r.isinternationalleague === 0 && r.iswomencompetition === 0 &&
      !excluded.has(Number(r.leagueid))).map(r => r.leagueid))
    return new Set(nativeTable(input, 'leagueteamlinks').filter(r => leagues.has(r.leagueid) &&
      !isNativeRepresentativeTeam(r.teamid) && ![111592, 131368, 132727, 132728, 132729, 132730].includes(Number(r.teamid))).map(r => Number(r.teamid)))
  }
  const oldClubs = ordinaryClubs(before), currentClubs = ordinaryClubs(current)
  const clubPricing = (input: NativeInput, ordinary: Set<number>, roster: typeof snapshot) => {
    const ratings = new Map<number, number[]>()
    const leagues = new Map(nativeTable(input, 'leagues').filter(r => r.isinternationalleague === 0 &&
      r.iswomencompetition === 0 && ![111,382,383,2000,2028,2092,2240,2255,2260,2261,2262,2263].includes(Number(r.leagueid)))
      .map(r => [Number(r.leagueid), r.level]))
    const links = new Map<number, Set<number>>()
    for (const {teamid,leagueid} of nativeTable(input,'leagueteamlinks')) {
      if (!ordinary.has(Number(teamid)) || !leagues.has(Number(leagueid))) continue
      const club = Number(teamid)
      if (!links.has(club)) links.set(club,new Set())
      links.get(club)?.add(Number(leagueid))
    }
    for (const player of roster.players) {
      const memberships = player.fields.club as {eaTeamId:number}[] ?? []
      const clubs = new Set(memberships.map(row => row.eaTeamId).filter(id => ordinary.has(id)))
      if (clubs.size !== 1 || memberships.some(row => row.eaTeamId === 111592) || typeof player.fields.overall !== 'number') continue
      const [club] = clubs
      if (!ratings.has(club)) ratings.set(club,[])
      ratings.get(club)?.push(player.fields.overall)
    }
    return new Map([...links].flatMap(([club, competition]) => {
      if (competition.size !== 1) return []
      const [league] = competition
      const values = (ratings.get(club) ?? []).sort((left, right) => left - right)
      const strength = values.length < 5 ? null : [.5,.8].map(q => {
        const index = (values.length - 1) * q, lower = Math.floor(index), upper = Math.ceil(index)
        return values[lower] + (values[upper] - values[lower]) * (index - lower)
      })
      return [[String(club),JSON.stringify([league,leagues.get(league),strength])]]
    }))
  }
  const oldPricing = before.sha256 === current.sha256 ? null : clubPricing(before,oldClubs,baseline)
  const currentPricing = oldPricing ? clubPricing(current,currentClubs,snapshot) : null
  const projectContext = projectNativeGameContext(current)
  const selected: SelectedEaCatalog = { schemaVersion: 1, edition: snapshot.scope.edition, version: current.version,
    snapshotId: snapshot.id, sourceSha256: current.sha256, players: {} }
  const previousSelection = process.env.EA_PREVIOUS_SELECTION_FILE || process.env.EA_PREVIOUS_SELECTION_SHA256
    ? readSelectedEaCatalog(process.env.EA_PREVIOUS_SELECTION_FILE, process.env.EA_PREVIOUS_SELECTION_SHA256) : null
  if (previousSelection && (previousSelection.edition !== selected.edition || Number(previousSelection.version) > Number(current.version) ||
      previousSelection.version === current.version && previousSelection.sourceSha256 !== current.sha256))
    throw Error('EA_RELEASE_PREVIOUS_SELECTION_SCOPE')
  if (previousSelection?.squadWageEvidence) selected.squadWageEvidence = previousSelection.squadWageEvidence
  const economyPath = process.env.EA_NATIVE_ECONOMICS_FILE
  const economyHash = process.env.EA_NATIVE_ECONOMICS_SHA256
  const applyReviewedEconomics = economyPath || economyHash ? await (async () => {
    if (!economyPath || !economyHash) throw Error('EA_RELEASE_ECONOMICS_RECEIPT_BINDING')
    const bytes = await fs.readFile(economyPath)
    if (sha256(bytes) !== economyHash) throw Error('EA_RELEASE_ECONOMICS_RECEIPT_BINDING')
    return reviewedCareerMoney(JSON.parse(bytes.toString('utf8')), current)
  })() : null
  const candidates: { eaId: string; name: unknown; row: SelectedEaRow; photo: string | null; corroboration: typeof corroborations extends Map<string, infer Evidence> ? Evidence | null : never }[] = []
  const projected = new Map<string, SelectedEaRow>()
  const olderRows = new Map<string, { row: typeof newRows[string]; detectedAt: string }>()
  const historicByVersion = new Map<string, string[]>()
  for (const [id, game] of Object.entries(stream.game)) {
    if (game.available || !game.lastDataVersion || game.lastDataVersion === before.version) continue
    const ids = historicByVersion.get(game.lastDataVersion) ?? []
    ids.push(id)
    historicByVersion.set(game.lastDataVersion, ids)
  }
  for (const [version, ids] of historicByVersion) {
    if (!/^[1-9]\d*$/.test(version)) throw Error('EA_RELEASE_HISTORICAL_VERSION_INVALID')
    const historical = await read<NativeInput>(path.join(root, 'worker', version, 'input.json'))
    if (historical.version !== version || historical.schemaHash !== current.schemaHash) throw Error('EA_RELEASE_HISTORICAL_SOURCE_MISMATCH')
    const needed = new Set(ids)
    for (const row of nativeTable(historical, 'players')) if (needed.has(String(row.playerid))) olderRows.set(String(row.playerid), { row, detectedAt: historical.detectedAt })
  }
  for (const [eaId, game] of Object.entries(stream.game)) {
    const person = staged.state.players[eaId]
    if (!person.birthDate || retained.has(eaId)) continue
    const historical = olderRows.get(eaId)
    const rawRow = game.available ? newRows[eaId] : historical?.row ?? oldRows[eaId]
    if (!rawRow) continue
    let attributes: Record<string, number> = {}
    try { attributes = rawRow.preferredposition1 === 0 ? keeperRosterAttributes(rawRow) : outfieldRosterAttributes(rawRow) }
    catch {
      attributes = Object.fromEntries(Object.entries(EA_OUTFIELD_ATTRIBUTE_FIELDS).flatMap(([target, key]) => {
        if (rawRow.preferredposition1 === 0 && !target.startsWith('gk')) return []
        const value = bounded(rawRow[key], 0, 99)
        return value === null ? [] : [[target, value]]
      }))
    }
    const roleSlots = Array.from({ length: 9 }, (_, i) => rawRow['role' + (i + 1)])
    const flags = ['trait1', 'trait2', 'icontrait1', 'icontrait2']
    const allZero = flags.every(k => rawRow[k] === 0)
    const unchanged = !!oldRows[eaId] && flags.every(k => typeof rawRow[k] === 'number' && rawRow[k] === oldRows[eaId][k])
    const clubs = (game.fields.club as { eaTeamId: number; name: string | null; jerseyNumber: number | null }[] ?? [])
      .filter(r => (game.available ? currentClubs : oldClubs).has(r.eaTeamId))
    const club = clubs.length === 1 && clubs[0].name ? { eaId: String(clubs[0].eaTeamId), name: clubs[0].name, shirt: bounded(clubs[0].jerseyNumber, 1, 99) } : null
    const primaryPosition = positionCodes[Number(rawRow.preferredposition1)] ?? null
    const positions = [...new Set((game.fields.positions as number[] ?? []).flatMap(i => positionCodes[i] && positionCodes[i] !== primaryPosition ? [positionCodes[i]] : []))]
    const nativeIdentity = game.available ? newPlayers.get(eaId) : oldPlayers.get(eaId)
    const nativeName = game.fields.name
    const nativeContext = game.available ? projectContext(eaId, rawRow) : null
    const contractYear = game.available && club && nativeContext?.gameLoan === null ? bounded(rawRow.contractvaliduntil, 1900, 2200) : null
    const row: SelectedEaRow = {
      playerId: person.playerId, birthDate: person.birthDate, available: game.available,
      ...nativeContext,
      ...(contractYear !== null ? { contractUntilYear: contractYear } : {}),
      ...(nativeIdentity?.birthDate && nativeIdentity.birthDate !== person.birthDate ? { gameBirthDate: nativeIdentity.birthDate } : {}),
      ...(typeof nativeName === 'string' && nativeName.trim() && nativeName.length <= 200 ? { gameName: nativeName } : {}),
      lastVersion: game.available ? current.version : game.lastDataVersion ?? before.version,
      observedAt: game.available ? current.detectedAt : historical?.detectedAt ?? before.detectedAt,
      overall: bounded(rawRow.overallrating, 1, 99), potential: bounded(rawRow.potential, 1, 99),
      position: primaryPosition, positions, attributes, gameAttributesAuthoritative: true,
      ...(primaryPosition === 'GOL' ? { goalkeeperGeneralAttributes: Object.fromEntries(
        Object.entries(EA_OUTFIELD_ATTRIBUTE_FIELDS).flatMap(([target, source]) => {
          const value = bounded(rawRow[source], 0, 99)
          return ['pace', 'shooting', 'passing', 'dribbling', 'defending', 'physical'].includes(target) ||
            target.startsWith('gk') || value === null ? [] : [[source, value]]
        })
      ) } : {}),
      roles: roleSlots.every(v => typeof v === 'number' && Number.isInteger(v) && (v >= 0 && v <= 49 || v >= 101 && v <= 149)) ? roleSlots as number[] : null,
      playStyles: unchanged ? 'UNCHANGED' : allZero ? 'ZERO' : 'UNKNOWN',
      gameTraitFlags: gameTraitFlags(rawRow),
      height: bounded(rawRow.height, 100, 250), weight: bounded(rawRow.weight, 30, 200), skillMoves: bounded(rawRow.skillmoves, 1, 5),
      weakFoot: bounded(rawRow.weakfootabilitytypecode, 1, 5), foot: bounded(rawRow.preferredfoot, 1, 2),
      reputation: bounded(rawRow.internationalrep, 1, 5), bodyCode: bounded(rawRow.bodytypecode, 0, 10000),
      accelerate: calculateAccelerateConsensus({ height: Number(rawRow.height), agility: Number(rawRow.agility), strength: Number(rawRow.strength), acceleration: Number(rawRow.acceleration) }), club
    }
    applyReviewedEconomics?.(eaId, rawRow, row)
    preserveNativeEconomics(previousSelection?.players[eaId], row, bounded(rawRow.contractvaliduntil, 2000, 2120) ?? undefined)
    const prior = previousSelection?.players[eaId]
    if (prior?.careerManagerMarket && row.available && !row.gameFreeAgent && row.playerId === prior.playerId &&
        row.club?.eaId === prior.careerManagerMarket.eaClubId &&
        (row.gameBirthDate ?? row.birthDate) === (prior.gameBirthDate ?? prior.birthDate) &&
        !row.careerMoney?.MARKET_VALUE && !row.careerScouting?.displayedXvt) {
      row.careerManagerMarket = {...prior.careerManagerMarket, snapshotSha256:current.sha256}
    }
    if (prior?.openFootballMarket && row.available && !row.gameFreeAgent && row.playerId === prior.playerId &&
        row.club?.eaId === prior.openFootballMarket.eaClubId &&
        (row.gameBirthDate ?? row.birthDate) === (prior.gameBirthDate ?? prior.birthDate) &&
        !row.careerMoney?.MARKET_VALUE && !row.careerScouting?.displayedXvt) {
      row.openFootballMarket = {...prior.openFootballMarket, snapshotSha256:current.sha256}
    }
    if (prior?.preliminaryMarket && row.available &&
        !row.gameFreeAgent && row.playerId === prior.playerId && row.club?.eaId === prior.preliminaryMarket.eaClubId &&
        (row.gameBirthDate ?? row.birthDate) === (prior.gameBirthDate ?? prior.birthDate) &&
        !row.careerMoney?.MARKET_VALUE && !row.careerScouting?.displayedXvt) {
      if (previousSelection?.sourceSha256 === current.sha256) {
        row.preliminaryMarket = prior.preliminaryMarket
      } else if (row.club && previousSelection?.sourceSha256 === before.sha256 &&
          samePreliminaryPricingInputs(oldRows[eaId],rawRow,oldPricing?.get(row.club.eaId),currentPricing?.get(row.club.eaId))) {
        row.preliminaryMarket = {...prior.preliminaryMarket, snapshotSha256:current.sha256,
          originSnapshotSha256:prior.preliminaryMarket.originSnapshotSha256 ?? prior.preliminaryMarket.snapshotSha256}
      }
    }
    projected.set(eaId, row)
    if (person.playerId.startsWith('draft-')) {
      const officialAvailable = !!row.club || row.gameFreeAgent === true
      if (row.available && officialAvailable && row.gameName && row.position && row.overall && row.potential) candidates.push({ eaId, name: game.fields.name, row, corroboration: corroborations.get(eaId) ?? null,
        photo: officialGamePortrait(eaId, row.birthDate)?.src ?? recoveredRealPortrait({ eaId, dateOfBirth: row.birthDate })?.src ?? null })
    } else selected.players[eaId] = row
  }

  const preliminaryFile = process.env.EA_REVIEWED_PRELIMINARY_FILE
  const preliminaryHash = process.env.EA_REVIEWED_PRELIMINARY_SHA256
  if (preliminaryFile || preliminaryHash) {
    if (!preliminaryFile || !/^[a-f0-9]{64}$/.test(preliminaryHash ?? '')) throw Error('EA_RELEASE_PRELIMINARY_BINDING')
    const payload = await fs.readFile(preliminaryFile)
    if (sha256(payload) !== preliminaryHash) throw Error('EA_RELEASE_PRELIMINARY_HASH')
    applyReviewedPreliminaryBatch(selected, JSON.parse(payload.toString()) as ReviewedPreliminaryBatch)
  }

  const queue = Object.values(staged.state.tasks).filter(task => task.revision === snapshot.id && task.status === 'READY').map(task => {
    const row = projected.get(task.eaId)
    const identity = byIdentity.get(task.eaId)
    const outcomes = {
      IDENTITY: row && !row.playerId.startsWith('draft-') ? 'CONFIRMED_EXISTING' : corroborations.has(task.eaId) ? 'RATINGS_IDENTITY_CORROBORATED' : 'INDEPENDENT_PERSON_EVIDENCE_REQUIRED',
      NATIVE_PROFILE: row && row.overall && row.potential && row.position && Object.keys(row.attributes).length ? 'NATIVE_PREPARED' : 'PROFILE_FIELDS_REQUIRED',
      REAL: 'REAL_EVIDENCE_REQUIRED',
      ECONOMICS: 'CAREER_MONEY_EVIDENCE_AND_UNITS_REQUIRED',
      ASSETS: identity?.club && officialGameClubAsset({ id: identity.club.id, eaId: identity.club.eaId }) && officialGameFlag(identity.nationality) ? 'CACHED_ASSETS' : 'ASSET_IDENTITY_OR_REGISTRY_REQUIRED',
      NEW_PORTRAIT: row && (officialGamePortrait(task.eaId, row.birthDate) || recoveredRealPortrait({ eaId: task.eaId, dateOfBirth: row.birthDate })) ? 'CACHED_PORTRAIT' : 'LICENSED_PORTRAIT_REQUIRED'
    }
    const outcome = outcomes[task.kind]
    return { ...task, status: ['CONFIRMED_EXISTING', 'NATIVE_PREPARED', 'CACHED_ASSETS', 'CACHED_PORTRAIT'].includes(outcome) ? 'DONE' : 'REVIEW',
      reason: outcome, resultHash: trackingHash({ taskId: task.id, outcome, snapshot: snapshot.id }), credits: 0 }
  })
  const coverage = Object.fromEntries(Object.entries({
    names: (c: typeof candidates[number]) => Boolean(c.name), birthDate: c => Boolean(c.row.birthDate),
    overall: c => c.row.overall !== null, potential: c => c.row.potential !== null,
    position: c => c.row.position !== null, attributes: c => Object.keys(c.row.attributes).length === (c.row.position === 'GOL' ? 5 : Object.keys(EA_OUTFIELD_ATTRIBUTE_FIELDS).length),
    roleSlots: c => c.row.roles !== null, bodyType: c => String(c.row.bodyCode) in bodyTypes.labels,
    accelerate: c => c.row.accelerate !== null, club: c => c.row.club !== null,
    shirt: c => c.row.club?.shirt != null, cachedPortrait: c => c.photo !== null,
    corroboratedInRatings: c => c.corroboration !== null, officialPortraitReference: c => c.corroboration?.portrait != null
  } satisfies Record<string, (candidate: typeof candidates[number]) => boolean>).map(([key, check]) => [key, candidates.filter(check).length]))
  const actions: Record<string, number> = {}
  for (const event of staged.state.events) if (event.revision === snapshot.id) actions[event.action] = (actions[event.action] ?? 0) + 1
  const bytes = JSON.stringify(selected)
  const report = {
    version: current.version, sourceSha256: current.sha256, artifactSha256: sha256(bytes), artifactBytes: Buffer.byteLength(bytes),
    lifecycleActive: Object.values(stream.game).filter(row => row.available).length,
    lifecycleHistorical: Object.values(stream.game).filter(row => !row.available).length,
    selectedActive: Object.values(selected.players).filter(row => row.available).length,
    selectedHistorical: Object.values(selected.players).filter(row => !row.available).length,
    stagedActions: actions, candidateNewRegistrations: candidates.length, approvedNewRegistrations: 0, coverage,
    previousReviewResolved: review.filter(item => expected.identityReview.includes(item.eaId) && item.decision === 'RESOLVED').length,
    remainingIdentityReview: retained.size, tasksEvaluated: queue.length, taskOutcomes: queue.reduce<Record<string, number>>((out, task) => {
      out[task.reason] = (out[task.reason] ?? 0) + 1
      return out
    }, {}), paidCalls: 0, productionWrites: 0
  }
  await fs.mkdir(output, { recursive: true })
  // Materialize the queue once, without rereading a 90 MB checkpoint per task.
  const applyReceipts = (state: LifecycleState) => {
    for (const item of queue) {
      const task = state.tasks[item.id]
      if (task.status !== 'READY') throw Error('EA_RELEASE_TASK_ALREADY_CHANGED')
      task.status = item.status as 'DONE' | 'REVIEW'
      task.resultHash = item.resultHash
      task.error = task.status === 'REVIEW' ? item.reason : null
    }
    if (queue.length) state.revision++
    return state
  }
  const state = mode === '--incremental'
    ? (await mutateLifecycle(lifecycle, staged.state.revision, applyReceipts)).state
    : applyReceipts(staged.state)
  for (const [name, data] of Object.entries({
    'catalog.json': bytes, 'identity-review.private.json': JSON.stringify(review), 'new-candidates.private.json': JSON.stringify(candidates),
    'enrichment-receipts.private.json': JSON.stringify(queue), 'lifecycle-state.private.json': JSON.stringify(state),
    'receipt.json': JSON.stringify(report, null, 2)
  })) await publishRedStarReceipt(path.join(output, name), data)
  console.log(JSON.stringify(report, null, 2))
}

main().catch(error => { console.error(error instanceof Error ? error.message : 'EA_RELEASE_FAILED'); process.exitCode = 1 })
