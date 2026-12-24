import { officialGamePortrait } from './officialGameVisuals'
import rows from './gamePortraitRecovery.json'
import type { Player } from '../types/player'

// Only reviewed missing portraits. A supplied photo always wins; no heuristic replacements.
export function recoveredGamePortrait(player: Pick<Player, 'image' | 'dateOfBirth' | 'nativeGameProfile' | 'transferContext'>) {
  if (player.transferContext === 'REAL' || !player.nativeGameProfile) return null
  const official=officialGamePortrait(player.nativeGameProfile.eaId,player.dateOfBirth)
  if(official&&player.image===official.src)return official
  if(player.image?.trim())return null
  return rows.find(row => !('scope' in row && row.scope === 'REAL') &&
    row.eaId === player.nativeGameProfile?.eaId && row.birthDate === player.dateOfBirth) ?? official ?? null
}

// The same licensed portrait may identify the same athlete in Real. Never replace
// an existing Real photo or weaken the exact EA identity and canonical DOB gate.
export function recoveredRealPortrait(player:{eaId?:string|null;dateOfBirth?:string|null;imageUrl?:string|null}) {
  if(player.imageUrl?.trim()||!player.eaId||!player.dateOfBirth)return null
  return rows.find(row=>row.eaId===player.eaId&&row.birthDate===player.dateOfBirth)??null
}
