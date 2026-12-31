import 'server-only'
import {cache} from 'react'
import {prisma} from '../lib/prisma'
import {readClubTrophies} from './clubTrophyRead'
import {projectPublicRead} from './publicReadProjection.server'
import {readHistoricalClubHonours} from './clubHistoricalHonours.server'
import {deduplicateTrophies} from '../lib/clubTrophies'
import type {RealTeamClub} from '../lib/clubRealTeamIdentity'
import {readClubHistorySupplement} from './clubHistorySupplement.server'

// React cache deduplicates this request; no cross-publication TTL can retain an old pointer.
export const getClubTrophies=cache(async(clubId:string,club?:RealTeamClub)=>{
  if(club&&club.id!==clubId)throw Error('CLUB_HISTORY_REQUEST_IDENTITY_CHANGED')
  const published=await projectPublicRead('clubs:trophies',[clubId],()=>readClubTrophies(prisma,clubId))
  const supplement=club?readClubHistorySupplement(club):null
  return {...published,historyFacts:supplement?.facts??null,records:deduplicateTrophies([...published.records,...(club?readHistoricalClubHonours(club):[]),...(supplement?.titles??[])])}
})
