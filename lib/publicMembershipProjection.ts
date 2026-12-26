import type {BoundClub,BoundMembership,JointTransferViews} from './jointTransferContexts'
import type {JointSelection} from '../services/jointTransferRead.server'
import {selectedGameMembership,projectedGameClub} from './realGameProjection'

export type DirectoryMembership=Pick<BoundMembership,'context'|'state'|'club'|'parentClub'|'nationalTeams'>
type View=Pick<NonNullable<JointTransferViews['game']>,'clubState'|'playingClub'|'displayContext'|'loanStatus'>
export type DirectoryJointSelection={
  eaId:string;game:DirectoryMembership|null;real:DirectoryMembership|null;excludedGame:boolean
  views:{game:View|null;real:View|null;gameEconomicsZero?:boolean}
}
/** Public filter scalars only. Never retain evidence/history or pretend to be a source payload. */
export function directoryJointSelection(value:JointSelection):DirectoryJointSelection {
  const {payload,views}=value,projected=views.game?.displayContext==='FUTSCOUT_PROJECTED',pending=views.game?.loanStatus==='PENDING_VERIFICATION'
  const club=(c:BoundClub|null):BoundClub|null=>c?{id:c.id,eaId:c.eaId,name:c.name,slug:c.slug,league:c.league?{id:c.league.id,name:c.league.name,slug:c.league.slug}:null}:null
  const member=(m:BoundMembership|null):DirectoryMembership|null=>m?{
    context:m.context,state:m.state,club:club(projected&&m.context==='GAME'?projectedGameClub(m.club):m.club),
    parentClub:club(projected&&m.context==='GAME'?projectedGameClub(m.parentClub):m.parentClub),nationalTeams:m.nationalTeams.map(t=>({eaTeamId:t.eaTeamId,name:t.name})),
  }:null
  const view=(v:JointTransferViews['game']):View|null=>v?{clubState:v.clubState,playingClub:v.playingClub?{id:v.playingClub.id,name:v.playingClub.name}:null,displayContext:v.displayContext,loanStatus:v.loanStatus}:null
  return {eaId:payload.eaPlayerId,game:views.game?member(selectedGameMembership(payload,projected,pending)):null,
    real:views.real?member(payload.jointTransfer.real):null,
    excludedGame:Boolean(views.game&&!payload.gameClubSnapshot&&projected&&!pending&&payload.jointTransfer.futscoutProjection?.status==='READY'&&payload.jointTransfer.futscoutProjection.representation==='EXCLUDED'),
    views:{game:view(views.game),real:view(views.real),...(typeof views.gameEconomicsZero==='boolean'?{gameEconomicsZero:views.gameEconomicsZero}:{})}}
}
