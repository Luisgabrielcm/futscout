import 'server-only'
import { cache } from 'react'
import { projectPublicRead } from './publicReadProjection.server'
import { prisma } from '../lib/prisma'
import { getPlayers } from './playerService'
import { getBrandAssetsForEntities } from './brandAssetReadService'
import { selectedEaCatalog } from '../lib/selectedEaCatalog.server'
import { HOME_CLUB_EA_IDS, HOME_LEAGUE_EA_IDS, HOME_CHALLENGE_CLUBS, homeRankingPlayer, challengeLabel } from '../lib/homeDiscovery'
import {gameCareerClubIds,gameCareerLeagues} from '../lib/gameCareerClubDirectory'
import {readCatalogueQuery} from '../lib/prismaReadOnly'
import {displayCatalogueClubName} from '../lib/sharedCatalogueVisuals'
import type { Locale } from '../lib/i18n'

async function readHomeDiscovery(locale:Locale) {
  const overall=await getPlayers({membershipContext:'GAME',sort:'overall-desc',pageSize:4},{locale,publicSearch:true})
  const potential=await getPlayers({membershipContext:'GAME',sort:'potential-desc',pageSize:4},{locale,publicSearch:true})
  const market=await getPlayers({membershipContext:'GAME',sort:'value-desc',pageSize:4},{locale,publicSearch:true})
  const selected=selectedEaCatalog()
  const eligible=new Set(gameCareerClubIds(selected))
  const wanted=[...new Set([...HOME_CLUB_EA_IDS,...HOME_CHALLENGE_CLUBS.map(c=>c.eaId)])].filter(id=>eligible.has(id))
  const clubs=wanted.length?await readCatalogueQuery(()=>prisma.club.findMany({where:{eaImportVisibility:'PUBLIC',externalId:{in:wanted}},
    select:{id:true,externalId:true,slug:true,name:true,imageUrl:true,league:{select:{id:true,name:true,slug:true}}},take:wanted.length})):[]
  const groups=gameCareerLeagues(selected).filter(group=>HOME_LEAGUE_EA_IDS.some(id=>id===String(group.eaId)))
  const leagues=groups.length?await readCatalogueQuery(()=>prisma.league.findMany({where:{id:{in:groups.map(group=>group.id)}},
    select:{id:true,externalId:true,name:true,slug:true},take:groups.length})):[]
  const assets=await getBrandAssetsForEntities({context:'GAME',clubIds:clubs.map(c=>c.id),leagueIds:leagues.map(l=>l.id)})
  const enriched=clubs.map(c=>({...c,name:displayCatalogueClubName(c),asset:assets.clubs.get(c.id)??null}))
  return {
    featured:overall.players,
    rankings:{overall:overall.players.map(homeRankingPlayer),potential:potential.players.map(homeRankingPlayer),market:market.players.filter(p=>p.marketValue!==null).map(homeRankingPlayer)},
    clubs:HOME_CLUB_EA_IDS.flatMap(id=>enriched.filter(c=>c.externalId===id)),
    leagues:HOME_LEAGUE_EA_IDS.flatMap(id=>groups.filter(g=>String(g.eaId)===id).flatMap(g=>leagues.filter(l=>l.id===g.id&&l.slug===g.slug).map(l=>({...l,name:g.name,asset:assets.leagues.get(l.id)??null})))),
    challenges:HOME_CHALLENGE_CLUBS.flatMap(rule=>enriched.filter(c=>c.externalId===rule.eaId).map(club=>({club,label:challengeLabel(rule.label,club.league.name)}))),
  }
}
/** Reuses the source-bookended, shared, versioned projection and its rollback/invalidation. */
export const getHomeDiscovery=cache((locale:Locale)=>projectPublicRead('home:discovery',
  [locale,new Date().toISOString().slice(0,7)],()=>readHomeDiscovery(locale)))
