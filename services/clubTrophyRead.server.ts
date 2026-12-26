import 'server-only'
import {cache} from 'react'
import {prisma} from '../lib/prisma'
import {readClubTrophies} from './clubTrophyRead'
import {projectPublicRead} from './publicReadProjection.server'

// React cache deduplicates this request; no cross-publication TTL can retain an old pointer.
export const getClubTrophies=cache((clubId:string)=>projectPublicRead('clubs:trophies',[clubId],()=>readClubTrophies(prisma,clubId)))
