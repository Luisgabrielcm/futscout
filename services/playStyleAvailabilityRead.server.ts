import 'server-only'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import type { PlayStyleAvailability } from '../lib/playStyleAvailability'
import { selectedEaPlayer } from '../lib/selectedEaCatalog.server'
import { selectedTraitState } from './selectedGameStyles'
type Entry = { eaId: string; birthDate: string; basis: 'ZERO_FLAGS_1199' | 'USER_CONFIRMED_VISUAL' | 'VISUAL_PATTERN_1199' | 'UNKNOWN' }
let cached: { key: string; rows: Map<string,Entry> } | undefined
function rows() {
  const file=path.resolve(process.cwd(),'private/playstyles/state1199.json'),hash=process.env.FUTSCOUT_PLAYSTYLE_STATE_SHA256,key=file+':'+hash
  if(cached?.key===key)return cached.rows
  if(!/^[a-f0-9]{64}$/.test(hash??''))throw Error('PLAYSTYLE_STATE_BINDING')
  const stat=fs.statSync(file);if(!stat.isFile()||stat.size>5*1024*1024)throw Error('PLAYSTYLE_STATE_SIZE')
  const bytes=fs.readFileSync(file);if(bytes.length>5*1024*1024||createHash('sha256').update(bytes).digest('hex')!==hash)throw Error('PLAYSTYLE_STATE_HASH')
  const d=JSON.parse(bytes.toString()) as {edition:string;rosterVersion:string;rows:Entry[]}
  if(d.edition!=='FC27'||d.rosterVersion!=='1199'||!Array.isArray(d.rows)||d.rows.length!==11224)throw Error('PLAYSTYLE_STATE_SCOPE')
  const map=new Map<string,Entry>()
  for(const row of d.rows){if(!/^[1-9]\d*$/.test(row.eaId)||!/^\d{4}-\d\d-\d\d$/.test(row.birthDate)||map.has(row.eaId)||!['ZERO_FLAGS_1199','USER_CONFIRMED_VISUAL','VISUAL_PATTERN_1199','UNKNOWN'].includes(row.basis))throw Error('PLAYSTYLE_STATE_ROW');map.set(row.eaId,row)}
  cached={key,rows:map};return map
}
export function readPlayStyleAvailability(player:{id?:string;externalId?:string|null;dateOfBirth?:Date|null},context:'GAME'|'REAL'='GAME'):PlayStyleAvailability|undefined {
  if(context==='REAL')return undefined
  const unknown:PlayStyleAvailability={status:'UNKNOWN'}
  const selected = selectedEaPlayer(player)
  const native = selectedTraitState(selected)
  if (native?.status === 'PARTIAL_OR_UNKNOWN') return { ...unknown, unresolvedNativeFlags: true, rosterVersion: selected?.lastVersion }
  if (native?.status === 'CONFIRMED_ABSENT' || (native === null && selected?.playStyles === 'ZERO')) return { status: 'NONE_CONFIRMED', basis: 'ZERO_FLAGS_SELECTED', rosterVersion: selected?.lastVersion }
  if (native?.status === 'IDENTIFIED') return undefined
  if (selected?.playStyles === 'UNKNOWN') return unknown
  if(process.env.FUTSCOUT_PLAYSTYLE_STATE_ENABLED!=='1'||!player.externalId||!player.dateOfBirth||!Number.isFinite(player.dateOfBirth.getTime()))return unknown
  try { const row=rows().get(player.externalId);if(!row||row.birthDate!==player.dateOfBirth.toISOString().slice(0,10)||row.basis==='UNKNOWN')return unknown
    return{status:row.basis==='VISUAL_PATTERN_1199'?'NONE_INFERRED':'NONE_CONFIRMED',basis:row.basis}
  } catch { return unknown }
}
