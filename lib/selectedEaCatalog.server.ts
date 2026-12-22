import { createHash } from 'node:crypto'
import fs from 'node:fs'
import type { PlayerPosition } from '../types/player'
import type { NativeGameLoan, NativeNationalTeam } from './eaNativeGameContext'
import { validCareerMoney, validCareerScouting, type CareerMoney, type CareerScoutingObservation } from './eaNativeEconomicContinuity'
import type { PreliminaryMarket } from './preliminaryMarket'
import { validOpenFootballMarket, type OpenFootballMarket } from './openFootballMarket'
import { validCareerManagerMarket, type CareerManagerMarket } from './careerManagerMarket'

export type SelectedEaRow = {
  playerId: string
  birthDate: string
  gameBirthDate?: string
  gameName?: string
  gameNationality?: string
  gameNationalityEaId?: number
  gameShirtName?: string
  gameNationalTeams?: NativeNationalTeam[]
  gameLoan?: NativeGameLoan | null
  gameFreeAgent?: true
  available: boolean
  archivedGameSourceSha256?: string
  lastVersion: string
  observedAt: string
  overall: number | null
  potential: number | null
  position: PlayerPosition | null
  positions: PlayerPosition[]
  attributes: Record<string, number>
  gameAttributesAuthoritative?: true
  goalkeeperGeneralAttributes?: Record<string, number>
  roles: number[] | null
  playStyles: 'UNCHANGED' | 'ZERO' | 'UNKNOWN'
  /** Authoritative FC27 flags. An absent tuple is a legacy selection with no raw evidence. */
  gameTraitFlags?: [number, number, number, number]
  height: number | null
  weight: number | null
  skillMoves: number | null
  weakFoot: number | null
  foot: number | null
  reputation: number | null
  bodyCode: number | null
  accelerate: 'Controlled' | 'Explosive' | 'Lengthy' | null
  club: { eaId: string; name: string; shirt: number | null } | null
  contractUntilYear?: number
  contractRosterVersion?: string
  squadWeeklyWageEur?: number
  squadWageRosterVersion?: string
  careerMoney?: CareerMoney
  careerScouting?: CareerScoutingObservation
  preliminaryMarket?: PreliminaryMarket
  openFootballMarket?: OpenFootballMarket
  careerManagerMarket?: CareerManagerMarket
}

export type SelectedEaCatalog = {
  schemaVersion: 1
  edition: string
  version: string
  snapshotId: string
  sourceSha256: string
  squadWageEvidence?: { careerSaveSha256: string; evidenceSha256: string }
  players: Record<string, SelectedEaRow>
}

export function validGameBirthDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
}

let cached: { binding: string; data: SelectedEaCatalog } | undefined
const verifiedHashes = new WeakMap<SelectedEaCatalog, string>()

export function verifiedEaCatalogueHash(selection: SelectedEaCatalog) {
  const hash = verifiedHashes.get(selection)
  if (!hash) throw Error('EA_CATALOG_SELECTION_NOT_VERIFIED')
  return hash
}

export function selectedEaCatalog() {
  const file = process.env.FUTSCOUT_EA_CATALOG_FILE
  const hash = process.env.FUTSCOUT_EA_CATALOG_SHA256
  const embedded = readBundledEaCatalogBinding()
  if (embedded) {
    if ((file !== undefined || hash !== undefined) && (file !== embedded.file || hash !== embedded.sha256))
      throw Error('EA_CATALOG_BINDING_CONFLICT')
    return readSelectedEaCatalog(embedded.file, embedded.sha256)
  }
  if (!file && !hash) return null
  return readSelectedEaCatalog(file, hash)
}

let bundledBinding: {file:string;sha256:string} | null | undefined
function readBundledEaCatalogBinding() {
  if (bundledBinding !== undefined) return bundledBinding
  let raw: Buffer
  try {
    raw=fs.readFileSync('private/ea-catalog/catalogue-release.json')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    bundledBinding=null
    return bundledBinding
  }
  if (raw.length>512) throw Error('EA_CATALOG_BINDING_INVALID')
  const binding=JSON.parse(raw.toString('utf8')) as {file?:unknown;sha256?:unknown}
  if (!binding || typeof binding.file!=='string' || typeof binding.sha256!=='string' ||
      !/^private\/ea-catalog\/catalog-[a-f0-9]{64}\.json$/.test(binding.file) ||
      !/^[a-f0-9]{64}$/.test(binding.sha256) || binding.file!==`private/ea-catalog/catalog-${binding.sha256}.json`)
    throw Error('EA_CATALOG_BINDING_INVALID')
  bundledBinding={file:binding.file,sha256:binding.sha256}
  return bundledBinding
}

export function readSelectedEaCatalog(file?: string, hash?: string) {
  if (!file || !hash || !/^[a-f0-9]{64}$/.test(hash)) throw Error('EA_CATALOG_BINDING_REQUIRED')
  const binding = file + ':' + hash
  if (cached?.binding === binding) return cached.data
  const bytes = fs.readFileSync(file)
  if (bytes.length > 32 * 1024 * 1024 || createHash('sha256').update(bytes).digest('hex') !== hash) throw Error('EA_CATALOG_INTEGRITY')
  const data = JSON.parse(bytes.toString('utf8')) as SelectedEaCatalog
  if (data.schemaVersion !== 1 || !/^FC\d{2}$/.test(data.edition) || !/^[1-9]\d*$/.test(data.version) ||
      ![data.sourceSha256, data.snapshotId].every(value => /^[a-f0-9]{64}$/.test(value)) ||
      !data.players || !Object.keys(data.players).length) throw Error('EA_CATALOG_FORMAT')
  const owners = new Set<string>()
  for (const [id, selected] of Object.entries(data.players)) {
    const archived = selected.archivedGameSourceSha256
    if (archived !== undefined && (selected.available || !/^[a-f0-9]{64}$/.test(archived) ||
        Number(selected.lastVersion)>=Number(data.version))) throw Error('EA_CATALOG_HISTORICAL_SOURCE')
    const row = archived ? {...selected,available:true} : selected
    const contextVersion = archived ? row.lastVersion : data.version
    const contextSource = archived ?? data.sourceSha256
    if (!/^[1-9]\d*$/.test(id) || !row.playerId || row.playerId.startsWith('draft-') || owners.has(row.playerId) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(row.birthDate) || typeof row.available !== 'boolean' ||
        !/^[1-9]\d*$/.test(row.lastVersion) || Number(row.lastVersion) > Number(data.version) ||
        !Number.isFinite(Date.parse(row.observedAt))) throw Error('EA_CATALOG_IDENTITY')
    if (row.gameFreeAgent !== undefined && (row.gameFreeAgent !== true || !row.available ||
        row.lastVersion !== contextVersion || row.club !== null || row.gameLoan !== null ||
        row.contractUntilYear !== undefined || row.careerMoney !== undefined || row.squadWeeklyWageEur !== undefined))
      throw Error('EA_CATALOG_FREE_AGENT_EVIDENCE')
    if (row.gameTraitFlags !== undefined && (!Array.isArray(row.gameTraitFlags) || row.gameTraitFlags.length !== 4 ||
        row.gameTraitFlags.some(flag => !Number.isInteger(flag) || flag < -2147483648 || flag > 4294967295))) throw Error('EA_CATALOG_GAME_TRAITS')
    if (row.gameBirthDate !== undefined && !validGameBirthDate(row.gameBirthDate)) throw Error('EA_CATALOG_GAME_BIRTH_DATE')
    if (row.gameNationalityEaId !== undefined && (!Number.isSafeInteger(row.gameNationalityEaId) || row.gameNationalityEaId <= 0)) throw Error('EA_CATALOG_NATIONALITY_ID')
    for (const value of [row.gameShirtName, row.gameNationality]) {
      if (value !== undefined && (typeof value !== 'string' || !value.trim() || value.length > 120)) throw Error('EA_CATALOG_NATIVE_LABEL')
    }
    if (row.gameName !== undefined && (typeof row.gameName !== 'string' || row.gameName.length > 200 || !row.gameName.trim())) throw Error('EA_CATALOG_GAME_NAME')
    if (row.contractUntilYear !== undefined && (!row.available || !row.club || row.lastVersion !== contextVersion ||
        !Number.isSafeInteger(row.contractUntilYear) || row.contractUntilYear < 1900 || row.contractUntilYear > 2200))
      throw Error('EA_CATALOG_CONTRACT_YEAR')
    if (row.contractRosterVersion !== undefined && (row.contractUntilYear === undefined ||
        !/^[1-9]\d*$/.test(row.contractRosterVersion) || Number(row.contractRosterVersion) > Number(row.lastVersion)))
      throw Error('EA_CATALOG_CONTRACT_VERSION')
    if (row.squadWageRosterVersion !== undefined && (row.squadWeeklyWageEur === undefined ||
        !/^[1-9]\d*$/.test(row.squadWageRosterVersion) || Number(row.squadWageRosterVersion) > Number(row.lastVersion)))
      throw Error('EA_CATALOG_SQUAD_WAGE_VERSION')
    if (row.squadWeeklyWageEur !== undefined) {
      if (!data.squadWageEvidence || !/^[a-f0-9]{64}$/.test(data.squadWageEvidence.careerSaveSha256) ||
        !/^[a-f0-9]{64}$/.test(data.squadWageEvidence.evidenceSha256) || !row.available || row.lastVersion !== contextVersion ||
        !row.club || row.gameLoan !== null || !row.contractUntilYear ||
        !Number.isSafeInteger(row.squadWeeklyWageEur) || row.squadWeeklyWageEur <= 0 || row.squadWeeklyWageEur > 100000000) {
        throw Error('EA_CATALOG_SQUAD_WAGE_EVIDENCE')
      }
    }
    if (row.careerMoney !== undefined && (!row.available || !row.club || row.gameLoan !== null ||
        !row.contractUntilYear || row.lastVersion !== contextVersion || !validCareerMoney(row.careerMoney, row.lastVersion)))
      throw Error('EA_CATALOG_CAREER_ECONOMICS')
    if (row.careerScouting !== undefined && !validCareerScouting(row, row.careerScouting))
      throw Error('EA_CATALOG_CAREER_SCOUTING')
    const managerMarket = row.careerManagerMarket
    if (managerMarket !== undefined && (!validCareerManagerMarket(managerMarket, id) || !row.available ||
        row.gameFreeAgent || !row.club || row.lastVersion !== contextVersion || row.club.eaId !== managerMarket.eaClubId ||
        managerMarket.snapshotSha256 !== contextSource || row.careerMoney?.MARKET_VALUE || row.careerScouting?.displayedXvt))
      throw Error('EA_CATALOG_CAREER_MANAGER_MARKET')
    const external = row.openFootballMarket
    if (external !== undefined && (!validOpenFootballMarket(external) || !row.available || row.gameFreeAgent ||
        row.lastVersion !== contextVersion || row.club?.eaId !== external.eaClubId ||
        external.snapshotSha256 !== contextSource || row.careerMoney?.MARKET_VALUE || row.careerScouting?.displayedXvt))
      throw Error('EA_CATALOG_OPENFOOTBALL_MARKET')
    const preliminary = row.preliminaryMarket
    if (preliminary !== undefined && (!preliminary || !row.available || row.gameFreeAgent || !row.club ||
        row.lastVersion !== contextVersion || row.club.eaId !== preliminary.eaClubId ||
        row.careerMoney?.MARKET_VALUE || row.careerScouting?.displayedXvt ||
        preliminary.snapshotSha256 !== contextSource || !/^[a-f0-9]{64}$/.test(preliminary.inputSha256) ||
        (preliminary.originSnapshotSha256 !== undefined && !/^[a-f0-9]{64}$/.test(preliminary.originSnapshotSha256)) ||
        preliminary.currency !== 'EUR' || preliminary.policyVersion !== 'futscout-preliminary-market-v1' ||
        !Number.isSafeInteger(preliminary.amount) || preliminary.amount <= 0))
      throw Error('EA_CATALOG_PRELIMINARY_MARKET')
    owners.add(row.playerId)
  }
  verifiedHashes.set(data, hash)
  cached = { binding, data }
  return data
}

export function selectedRosterMembership(row: SelectedEaRow | null): 'NG_FA' | 'CLUB' | undefined {
  if (!row?.available) return undefined
  return row.gameFreeAgent ? 'NG_FA' : row.club ? 'CLUB' : undefined
}

export function selectedEaPlayer(player: { id?: string; externalId?: string | null; dateOfBirth?: Date | null }) {
  const selection = selectedEaCatalog()
  const row = player.externalId && selection?.players[player.externalId]
  if (!row || row.playerId !== player.id || row.birthDate !== player.dateOfBirth?.toISOString().slice(0, 10)) return null
  return row
}
