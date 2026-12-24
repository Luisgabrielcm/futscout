import 'server-only'
import {cache} from 'react'
import {prisma} from '../lib/prisma'
import {readClubTrophies} from './clubTrophyRead'

// React cache deduplicates this request; no cross-publication TTL can retain an old pointer.
export const getClubTrophies=cache((clubId:string)=>readClubTrophies(prisma,clubId))
