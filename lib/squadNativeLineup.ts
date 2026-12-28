import data from "./fc27ClubLineups.json"
import type { SelectedEaCatalog } from "./selectedEaCatalog.server"
import { SQUAD_FORMATIONS, squadSlots, type SquadSetup, type SquadFormation } from "./squadBuilder"
// Same canonical positions as the validated EA catalogue projector. The team
// link additionally distinguishes SUB=28 and RES=29; neither is a starter.
const positions: Record<number, string> = {0:'GOL',2:'LD',3:'LD',4:'ZAG',5:'ZAG',6:'ZAG',7:'LE',8:'LE',9:'VOL',10:'VOL',11:'VOL',12:'MD',13:'MC',14:'MC',15:'MC',16:'ME',17:'MEI',18:'MEI',19:'MEI',20:'SA',21:'SA',22:'SA',23:'PD',24:'ATA',25:'ATA',26:'ATA',27:'PE'}
export type NativeLineupIndex = {version: string; sourceSha256: string; clubs: Record<string, number[][]>}
export type NativeRosterIdentity = { id: string; externalId: string | null; slug: string; nativeIdentityVerified?: boolean }
export function nativeClubSquadSetup(roster: readonly NativeRosterIdentity[], selection: SelectedEaCatalog | null, index: NativeLineupIndex = data): SquadSetup | null {
  if (!selection || selection.edition !== "FC27" || selection.version !== index.version || selection.sourceSha256 !== index.sourceSha256 || !roster.length) return null
  const teamIds = new Set(roster.map(player => player.externalId && selection.players[player.externalId]?.club?.eaId))
  if (teamIds.size !== 1 || ![...teamIds][0]) return null
  const clubEaId = [...teamIds][0] as string
  if (index.clubs[clubEaId]?.some(([id,position]) => !Number.isInteger(id) || !Number.isInteger(position) || position < 0 || position > 29)) return null
  const native = index.clubs[clubEaId]?.filter(([,position]) => position >= 0 && position < 28)
  if (!native || native.length !== 11 || new Set(native.map(([id]) => id)).size !== 11 || new Set(native.map(([,position]) => position)).size !== 11 || native.filter(([,position]) => position === 0).length !== 1 || native.some(([,position]) => !positions[position])) return null
  const byId = new Map(roster.map(player => [player.externalId,player]))
  const positionIsInvalid = (id: number) => native.some(([playerId,position]) => playerId === id && position === 0 && selection.players[String(id)]?.position !== "GOL")
  if (native.some(([id]) => { const player = byId.get(String(id)), row = selection.players[String(id)]; return !player || !player.nativeIdentityVerified || !row?.available || positionIsInvalid(id) || row.playerId !== player.id || row.club?.eaId !== clubEaId })) return null
  const signature = native.map(([,position]) => positions[position]).sort().join(',')
  const formation = (Object.keys(SQUAD_FORMATIONS) as SquadFormation[]).find(key => squadSlots(key).flat().map(slot => slot.position).sort().join(',') === signature)
  if (!formation) return null
  const remaining = [...native].sort((a,b) => b[1] - a[1]), lineup: Record<string,string> = {}
  for (const slot of squadSlots(formation).flat()) {
    const i = remaining.findIndex(([,position]) => positions[position] === slot.position)
    if (i < 0) return null
    lineup[slot.id] = byId.get(String(remaining.splice(i,1)[0][0]))!.slug
  }
  return {formation,lineup,source:{kind:'NATIVE',version:selection.version,sourceSha256:selection.sourceSha256,clubEaId}}
}

/** SUB (28) is a confirmed bench link; RES (29) remains in the rest of the
 * squad. Missing or incompatible evidence never turns every other player into
 * a substitute. Reuse the complete starting-XI identity/version gates. */
export function nativeClubRosterRoles(roster:readonly NativeRosterIdentity[],selection:SelectedEaCatalog|null,index:NativeLineupIndex=data){
  const setup=nativeClubSquadSetup(roster,selection,index)
  if(!setup||setup.source?.kind!=='NATIVE'||!selection)return {setup:null,starters:[] as string[],substitutes:[] as string[]}
  const clubEaId=setup.source.clubEaId
  if(!clubEaId)return {setup:null,starters:[] as string[],substitutes:[] as string[]}
  const byId=new Map(roster.map(player=>[player.externalId,player]))
  const starters=roster.filter(player=>Object.values(setup.lineup).includes(player.slug)).map(player=>player.id)
  const substitutes=(index.clubs[clubEaId]??[]).flatMap(([id,position])=>{
    const player=byId.get(String(id)),row=selection.players[String(id)]
    return position===28&&player?.nativeIdentityVerified&&row?.available&&row.playerId===player.id&&row.club?.eaId===clubEaId&&!starters.includes(player.id)?[player.id]:[]
  })
  return {setup,starters,substitutes:[...new Set(substitutes)]}
}

export function createNativeLineupIndex(input: {version: string; sha256: string; tables: {name: string; records: Record<string,unknown>[]}[]}): NativeLineupIndex {
  if (typeof input.version !== 'string' || !/^\d+$/.test(input.version) || !/^[a-f0-9]{64}$/.test(input.sha256)) throw Error('INVALID_NATIVE_LINEUP_SOURCE')
  const teams = input.tables.find(t=>t.name==='teams'), links = input.tables.find(t=>t.name==='teamplayerlinks')
  if (!teams || !links) throw Error('NATIVE_LINEUP_TABLES_MISSING')
  const male = new Set(teams.records.filter(r=>r.gender===0).map(r=>r.teamid))
  const clubs: Record<string,number[][]> = {}
  for (const row of links.records) if (male.has(row.teamid)) {
    if (![row.playerid,row.position,row.teamid].every(Number.isInteger)) throw Error('INVALID_NATIVE_LINEUP_ROW')
    ;(clubs[String(row.teamid)]??=[]).push([row.playerid as number,row.position as number])
  }
  for (const rows of Object.values(clubs)) rows.sort((a,b)=>a[1]-b[1]||a[0]-b[0])
  return {version:input.version,sourceSha256:input.sha256,clubs}
}
