import evidence from './nativeClubAbsence1199.json'
import type { NativeFc27Profile } from './nativeFc27Profile.server'
import type { JointTransferViews } from './jointTransferContexts'
const rows = new Map(evidence.players.map(r=>[r[0],{dateOfBirth:r[1],nationalId:r[2]}]))
/** NG-FA plus a national-team link proves no ordinary club in1199, not Real free agency. */
export function nativeClubAbsence1199(profile: NativeFc27Profile | null | undefined, displayedEaClubId?: string | null, game?: JointTransferViews['game']) {
 const row=profile && rows.get(profile.eaId)
 if(!profile || row?.dateOfBirth!==profile.dateOfBirth || profile.shirtNumberStatus!=='NO_ORDINARY_GAME_CLUB' || profile.gameClub || profile.gameClubShirtNumber!==null || displayedEaClubId) return false
 if(game && (game.displayContext!=='GAME' || game.playingClub)) return false
 const proof=game?.teamAssignments ?? game?.fieldShirts
 if(proof && (proof.rosterVersion!==evidence.rosterVersion || proof.snapshotHash!==evidence.snapshotHash)) return false
 const version=game?.evidence?.snapshot?.version
 if(version && version!==evidence.rosterVersion) {
  const legacy=game?.evidence?.snapshot
  const matching=version===evidence.legacyContext.version && legacy?.contentHash===evidence.legacyContext.contentHash && game?.clubState==='FREE_AGENT' && game.nationalTeams.length===1 && game.nationalTeams[0].eaTeamId===row?.nationalId
  if(!matching) return false
 }
 return true
}
