import evidence from './nativeClubAbsence1199.json'
import type { NativeFc27Profile } from './nativeFc27Profile.server'
import type { JointTransferViews } from './jointTransferContexts'
const rows = new Map(evidence.players.map(r=>[r[0],r[1]]))
/** NG-FA plus a national-team link proves no ordinary club in1199, not Real free agency. */
export function nativeClubAbsence1199(profile: NativeFc27Profile | null | undefined, displayedEaClubId?: string | null, game?: JointTransferViews['game']) {
 if(!profile || rows.get(profile.eaId)!==profile.dateOfBirth || profile.shirtNumberStatus!=='NO_ORDINARY_GAME_CLUB' || profile.gameClub || profile.gameClubShirtNumber!==null || displayedEaClubId) return false
 if(game && (game.displayContext!=='GAME' || game.playingClub)) return false
 const proof=game?.teamAssignments ?? game?.fieldShirts
 if(proof && (proof.rosterVersion!==evidence.rosterVersion || proof.snapshotHash!==evidence.snapshotHash)) return false
 const version=game?.evidence?.snapshot?.version
 if(version && version!==evidence.rosterVersion) return false
 return true
}
