import 'server-only'
import {cache} from 'react'
import {prisma} from '../lib/prisma'
import {readClubTrophies} from './clubTrophyRead'
import {projectPublicRead} from './publicReadProjection.server'
import {readHistoricalClubHonours} from './clubHistoricalHonours.server'
import {deduplicateTrophies} from '../lib/clubTrophies'
import type {RealTeamClub} from '../lib/clubRealTeamIdentity'

// React cache deduplicates this request; no cross-publication TTL can retain an old pointer.
export const getClubTrophies=cache(async(clubId:string,club?:RealTeamClub)=>{
  if(club&&club.id!==clubId)throw Error('CLUB_HISTORY_REQUEST_IDENTITY_CHANGED')
  const published=await projectPublicRead('clubs:trophies',[clubId],()=>readClubTrophies(prisma,clubId))
  return {...published,records:deduplicateTrophies([...published.records,...(club?readHistoricalClubHonours(club):[])])}
})
