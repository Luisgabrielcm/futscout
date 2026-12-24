import { createHash } from 'node:crypto'
import { calculateAccelerateConsensus } from './accelerate1199'
import { gameTraitFlags } from './gameTraitFlags'
import { nativeTable, nativeWeeklySnapshot, type NativeInput, type NativeRow } from './eaWeeklyCatalog'
import { EA_OUTFIELD_ATTRIBUTE_FIELDS, keeperRosterAttributes, outfieldRosterAttributes } from './eaRosterAttributeAdapter'
import { isNativeRepresentativeTeam, projectNativeGameContext } from './eaNativeGameContext'
import { preserveNativeEconomics, reviewedCareerMoney } from './eaNativeEconomicContinuity'
import { samePreliminaryPricingInputs } from './preliminaryMarket'
import type { SelectedEaCatalog, SelectedEaRow } from './selectedEaCatalog.server'
import type { PlayerPosition } from '../types/player'
import type { EaMaleCandidate, EaMaleManifest } from '../services/eaMaleImportBatches'

const positions: Readonly<Record<number, PlayerPosition>> = {
  0:'GOL',2:'LD',3:'LD',4:'ZAG',5:'ZAG',6:'ZAG',7:'LE',8:'LE',9:'VOL',10:'VOL',11:'VOL',
  12:'MD',13:'MC',14:'MC',15:'MC',16:'ME',17:'MEI',18:'MEI',19:'MEI',20:'SA',21:'SA',22:'SA',
  23:'PD',24:'ATA',25:'ATA',26:'ATA',27:'PE',
}
const nonClubLeagues = new Set([111,382,383,2000,2028,2092,2240,2255,2260,2261,2262,2263])
const specialTeams = new Set([111592,131368,132727,132728,132729,132730,132888])
const cardGroups = new Set(['pace','shooting','passing','dribbling','defending','physical'])
const digest = (value: string) => createHash('sha256').update(value).digest('hex')
const bounded = (value: unknown, min: number, max: number) =>
  typeof value==='number' && Number.isInteger(value) && value>=min && value<=max ? value : null

export type SelectedCatalogueOwner = { playerId: string; birthDate: string }
type Membership = { eaTeamId: number; name: string | null; jerseyNumber: number | null }

export function projectEaSelection({
  prior, before, after, reconciled, economics, unchangedPreliminaryOwners,
}: {
  prior: SelectedEaCatalog; before: NativeInput; after: NativeInput;
  reconciled: Record<string, SelectedCatalogueOwner>;
  economics?: Parameters<typeof reviewedCareerMoney>[0];
  unchangedPreliminaryOwners?: ReadonlySet<string>;
}) {
  if (prior.version!==before.version || prior.sourceSha256!==before.sha256 || prior.edition!=='FC27' ||
      !/^[1-9]\d*$/.test(after.version) || BigInt(after.version)<=BigInt(before.version) ||
      before.schemaHash!==after.schemaHash || !before.complete || !after.complete)
    throw Error('EA_SELECTION_SOURCE_BINDING')
  const priorSnapshot = nativeWeeklySnapshot(before)
  const snapshot = nativeWeeklySnapshot(after)
  if (snapshot.players.length < priorSnapshot.players.length * .95) throw Error('EA_SELECTION_TRUNCATED_ROSTER')
  const priorNative = new Map(nativeTable(before,'players').map(row=>[String(row.playerid),row]))
  const rows = new Map(nativeTable(after,'players').map(row=>[String(row.playerid),row]))
  const previousPlayers = new Map(priorSnapshot.players.map(player=>[player.eaId,player]))
  const leagues = new Set(nativeTable(after,'leagues').filter(row=>row.isinternationalleague===0 &&
    row.iswomencompetition===0 && !nonClubLeagues.has(Number(row.leagueid))).map(row=>Number(row.leagueid)))
  const clubs = new Set(nativeTable(after,'leagueteamlinks').filter(row=>leagues.has(Number(row.leagueid)) &&
    !specialTeams.has(Number(row.teamid)) && !isNativeRepresentativeTeam(row.teamid)).map(row=>Number(row.teamid)))
  const nativeContext = projectNativeGameContext(after)
  const reviewedMoney = economics && reviewedCareerMoney(economics,after)
  const active: Record<string,SelectedEaRow> = {}
  const registrations: EaMaleCandidate[] = []
  const retained: { eaId: string; reason: string }[] = []
  const linkedPrior: Record<string,SelectedCatalogueOwner> = {}
  const priorityProof = digest(JSON.stringify([after.sha256,snapshot.id,'EA_FC27_OFFICIAL_CAREER_MEMBERSHIP']))
  for (const player of snapshot.players) {
    const id = player.eaId
    const old = prior.players[id]
    const resolved = reconciled[id]
    const owner = old ?? resolved
    const raw = rows.get(id)!
    const nativeBirth = player.birthDate
    if (!nativeBirth || (old && previousPlayers.has(id) && previousPlayers.get(id)?.birthDate!==nativeBirth) ||
        (owner && (old?.gameBirthDate ?? owner.birthDate)!==nativeBirth) ||
        (old && resolved && (old.playerId!==resolved.playerId || old.birthDate!==resolved.birthDate))) {
      if (old) throw Error('EA_SELECTION_EXISTING_IDENTITY_CONFLICT')
      retained.push({eaId:id,reason:'IDENTITY_REVIEW'})
      continue
    }
    const context = nativeContext(id,raw)
    const membership = (player.fields.club as Membership[] ?? []).filter(row=>clubs.has(row.eaTeamId))
    const gameClub = membership.length===1 && membership[0]?.name ? {
      eaId:String(membership[0].eaTeamId),name:membership[0].name,shirt:bounded(membership[0].jerseyNumber,1,99),
    } : null
    if (membership.length>1 || gameClub && context.gameFreeAgent || context.gameLoan && !gameClub) {
      if (old) throw Error('EA_SELECTION_EXISTING_CLUB_CONFLICT')
      retained.push({eaId:id,reason:'CLUB_REVIEW'})
      continue
    }
    if (!old && !gameClub && !context.gameFreeAgent) {
      retained.push({eaId:id,reason:'NO_CAREER_MEMBERSHIP'})
      continue
    }
    const position = positions[Number(raw.preferredposition1)]
    const overall = bounded(raw.overallrating,1,99)
    const potential = bounded(raw.potential,1,99)
    const gameName = player.fields.name
    if (!position || overall===null || potential===null || typeof gameName!=='string' || !gameName.trim() || gameName.length>200) {
      if (old) throw Error('EA_SELECTION_EXISTING_NATIVE_MINIMUM_MISSING')
      retained.push({eaId:id,reason:'NATIVE_MINIMUM_INCOMPLETE'})
      continue
    }
    const keeper = position==='GOL'
    const attributes = keeper ? keeperRosterAttributes(raw) : outfieldRosterAttributes(raw)
    const secondary = [...new Set((player.fields.positions as number[]).flatMap(code=>
      positions[code] && positions[code]!==position ? [positions[code]] : []))]
    const roles = Array.from({length:9},(_,index)=>raw['role'+(index+1)])
    const nativeYear = gameClub && context.gameLoan===null ? bounded(raw.contractvaliduntil,1900,2200) ?? undefined : undefined
    const traits = gameTraitFlags(raw)
    if (!traits) throw Error('EA_SELECTION_RAW_TRAITS_MISSING')
    const projected: SelectedEaRow = {
      ...context,playerId:owner?.playerId ?? `draft-${id}`,birthDate:owner?.birthDate ?? nativeBirth,
      gameBirthDate:nativeBirth,gameName,available:true,lastVersion:after.version,observedAt:after.detectedAt,
      overall,potential,position,positions:secondary,attributes,gameAttributesAuthoritative:true,
      goalkeeperGeneralAttributes:keeper ? Object.fromEntries(Object.entries(EA_OUTFIELD_ATTRIBUTE_FIELDS).flatMap(([target,field])=>{
        const value=bounded(raw[field],0,99)
        return cardGroups.has(target)||target.startsWith('gk')||value===null ? [] : [[field,value]]
      })) : undefined,
      roles:roles.every(value=>bounded(value,0,49)!==null||bounded(value,101,149)!==null) ? roles as number[] : null,
      playStyles:'UNCHANGED',gameTraitFlags:traits,
      height:bounded(raw.height,100,250),weight:bounded(raw.weight,30,200),skillMoves:bounded(raw.skillmoves,1,5),
      weakFoot:bounded(raw.weakfootabilitytypecode,1,5),foot:bounded(raw.preferredfoot,1,2),
      reputation:bounded(raw.internationalrep,1,5),bodyCode:bounded(raw.bodytypecode,0,10000),
      accelerate:calculateAccelerateConsensus({height:Number(raw.height),agility:Number(raw.agility),
        strength:Number(raw.strength),acceleration:Number(raw.acceleration)}),
      club:gameClub,contractUntilYear:nativeYear,contractRosterVersion:nativeYear?after.version:undefined,
    }
    if (gameClub&&!context.gameFreeAgent) {
      preserveNativeEconomics(old,projected,nativeYear)
      reviewedMoney?.(id,raw,projected)
      if (!projected.careerMoney?.MARKET_VALUE&&!projected.careerScouting?.displayedXvt && old?.available && old.club?.eaId===gameClub.eaId) {
        if (old.careerManagerMarket) projected.careerManagerMarket = {
          ...old.careerManagerMarket,originSnapshotSha256:old.careerManagerMarket.originSnapshotSha256??old.careerManagerMarket.snapshotSha256,snapshotSha256:after.sha256,
        }
        if (old.openFootballMarket) projected.openFootballMarket = {
          ...old.openFootballMarket,originSnapshotSha256:old.openFootballMarket.originSnapshotSha256??old.openFootballMarket.snapshotSha256,snapshotSha256:after.sha256,
        }
        const beforeRow=priorNative.get(id)
        if (old.preliminaryMarket && unchangedPreliminaryOwners?.has(id) &&
            samePreliminaryPricingInputs(beforeRow,raw,old.club.eaId,gameClub.eaId) &&
            beforeRow?.birthdate===raw.birthdate && beforeRow?.nationality===raw.nationality &&
            JSON.stringify(previousPlayers.get(id)?.fields.league)===JSON.stringify(player.fields.league)) {
          projected.preliminaryMarket = {
            ...old.preliminaryMarket,originSnapshotSha256:old.preliminaryMarket.originSnapshotSha256??old.preliminaryMarket.snapshotSha256,
            snapshotSha256:after.sha256,
          }
        }
      }
    }
    active[id]=projected
    if (!old && resolved) linkedPrior[id]=resolved
    if (!owner) {
      const free = context.gameFreeAgent===true
      const addition: Omit<EaMaleCandidate,'contentHash'> = {
        eaPlayerId:id,name:gameName,dateOfBirth:nativeBirth,primaryPosition:position,overall,potential,
        nationality:context.gameNationality ?? null,secondaryPositions:secondary,attributes,club:gameClub?{eaTeamId:gameClub.eaId}:null,
        clubStatus:free?'FREE_AGENT_EA':'KNOWN_CLUB',sourceTeamLinks:free ?
          [{eaTeamId:'111592',classification:'EA_NG_FA'}]:[{eaTeamId:gameClub!.eaId,classification:'MALE_CLUB'}],
        priorityCategory:free?'ACTIVE_GAME_CLUB_UNAVAILABLE':'ACTIVE_CLUB',priorityEvidenceHash:priorityProof,
        ...(keeper?{keeperAttributesOnly:true}:{}),
        ...(free?{gameRosterMembership:{kind:'EA_NG_FA',eaTeamId:'111592',eaLeagueId:'382',sourceSha256:after.sha256,realClubState:'UNKNOWN'}}:{}),
        issues:[],
      }
      registrations.push({...addition,contentHash:digest(JSON.stringify(addition))})
    }
  }
  return {projected:{
    edition:'FC27',version:after.version,sourceSha256:after.sha256,snapshotId:snapshot.id,complete:true,
    expectedPlayers:snapshot.players.length,nativeIds:snapshot.players.map(row=>row.eaId),
    squadWageEvidence:prior.squadWageEvidence,active,reconciled:linkedPrior,
  },registrations,retained,priorityProof}
}

export function projectedWriterManifest(
  projection: ReturnType<typeof projectEaSelection>, worker: string, batchKey: string,
): EaMaleManifest {
  if (!/^[a-f0-9]{40}$/.test(worker) || !/^[a-f0-9]{64}$/.test(batchKey))throw Error('EA_SELECTION_WRITER_BINDING')
  const candidates=projection.registrations
  const batches:EaMaleManifest['batches']=[]
  for (const clubStatus of ['KNOWN_CLUB','FREE_AGENT_EA'] as const) {
    const group=candidates.filter(candidate=>candidate.clubStatus===clubStatus)
    for (let index=0;index<group.length;index+=100) {
      const batch=group.slice(index,index+100)
      batches.push({id:`catalog-${batchKey}-${batches.length+1}`,status:'PREPARED_NO_WRITE',publicationAllowed:false,clubStatus,
        count:batch.length,eaPlayerIds:batch.map(row=>row.eaPlayerId),batchHash:digest(batch.map(row=>row.contentHash).join('\n'))})
    }
  }
  return {
    priorityManifestHash:projection.priorityProof,source:{commit:worker,binarySha256:projection.projected.sourceSha256,rosterDate:null,rightsForPublicUse:'APPROVED'},
    candidates,batches,selectionHash:digest(candidates.map(row=>row.contentHash).join('\n')),
  }
}
