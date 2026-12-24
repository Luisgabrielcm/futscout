import type {Prisma} from '../app/generated/prisma/client'
import { relationalReadClient } from './relationalRead.server'
import "server-only"
import type { BoundClub } from "../lib/jointTransferContexts"
import { projectPlayerRealStatistics } from './realStatisticsRead.server'
import { canReadClubContexts } from "../lib/clubContextReadGate"
import { jointReadConfiguration } from "../lib/jointTransferContexts"

import { cache } from "react"
import { concurrentCatalogueReads } from "../lib/concurrentCatalogueReads"
import { prisma } from "../lib/prisma"
import type { PlayerRealLifeProfile } from "../types/playerRealLife"
import { getBrandAssetsForEntities } from "./brandAssetReadService"
import { economicMarketValueReadSelect, readEconomicMarketValue } from "../lib/economicData/read"
import { selectedEaPlayer } from "../lib/selectedEaCatalog.server"

// Share the profile read between the page and generateMetadata for one render.
const pendingProfiles=concurrentCatalogueReads<string,PlayerRealLifeProfile|null>(64)
export const getPlayerRealLifeBySlug = cache((slug:string)=>pendingProfiles(slug,()=>readRealLifeProfile(slug)))
async function readRealLifeProfile(slug: string): Promise<PlayerRealLifeProfile | null> {
  const args = {
    where: { slug },
    select: {
      id: true,
      apiFootballId: true,
      externalId: true,
      eaImportVisibility: true,
      slug: true,
      name: true,
      imageUrl: true,
      dateOfBirth: true,
      nationality: true,
      economicCurrents: economicMarketValueReadSelect,
      realLifeStats: {
        // Verify the digest against every persisted source scalar before the
        // public projection strips uncertain/internal fields. A legacy narrow
        // select cannot establish the expanded-metric provenance contract.
        orderBy: [{ season: "desc" }, { competitionName: "asc" }, { id: "asc" }],
      },
      club: {
        select: {
          id: true,
          slug: true,
          name: true,
          league: { select: { id: true, slug: true, name: true } },
        },
      },
      approvedCurrentClub: {
        select: {
          approvedClub: {
            select: {
              id: true,
              externalId: true,
              slug: true,
              name: true,
              imageUrl: true,
              league: {
                select: {
                  id: true,
                  slug: true,
                  name: true,
                },
              },
            },
          },
        },
      },
    },
  } satisfies Prisma.PlayerFindUniqueArgs
  const joinedReader=await relationalReadClient()
  const player=joinedReader ? await joinedReader.player.findUnique({...args,relationLoadStrategy:'join'}) : await prisma.player.findUnique(args)

  if (!player || player.eaImportVisibility !== "PUBLIC") return null
  const selected = selectedEaPlayer({ id: player.id, externalId: player.externalId, dateOfBirth: player.dateOfBirth ?? null })
  const realClub = player.approvedCurrentClub?.approvedClub ?? null
  const [joint,clubContexts,statistics] = await Promise.all([
    jointReadConfiguration(globalThis.process?.env) ? import('./jointTransferRead.server').then(async reader=>
      (await reader.readJointTransferSelections([player.externalId])).get(player.externalId??'')) : undefined,
    canReadClubContexts(player.externalId,globalThis.process?.env) ? import('./playerClubContexts').then(reader=>reader.readPlayerClubContexts(player.externalId!)) : undefined,
    projectPlayerRealStatistics([{...player,realLifeStats:player.realLifeStats??[]}]),
  ])
  // Registry identities follow the authenticated Real membership, never a name
  // match or the Game club. Keep these presentation assets outside signed data.
  const realMembership = joint?.payload.jointTransfer.real?.club
  const activeRealClub = (joint?.views.real?.clubState === "CLUB" && realMembership?.id === joint.views.real.playingClub?.id
    ? realMembership : null) as BoundClub | null
  const legacyReal = clubContexts?.real
  const legacyMatchesApproved = legacyReal?.status === "CLUB" && legacyReal.club?.eaId &&
    legacyReal.club.eaId === realClub?.externalId
  const displayClubId = joint?.views.real ? activeRealClub?.id : clubContexts && !legacyMatchesApproved ? undefined : realClub?.id
  const lineup = displayClubId && process.env.OFFICIAL_LINEUPS_ENABLED === "true"
    ? await (await import("./officialLineupService")).getLatestOfficialClubLineup(displayClubId) : null
  const appearances = lineup ? [...lineup.startXI, ...(lineup.substitutes ?? [])].filter(row => row.catalog?.id === player.id) : []
  const appearance = appearances.length === 1 ? appearances[0] : undefined
  const assets = await getBrandAssetsForEntities({
    clubIds: [player.club?.id, realClub?.id, activeRealClub?.id].filter((id): id is string => Boolean(id)),
    leagueIds: [player.club?.league?.id, realClub?.league.id, activeRealClub?.league?.id].filter((id): id is string => Boolean(id)),
  })

  return {
    ...(joint ? { transferContexts: joint.views } : {}),
    ...(activeRealClub ? { realTeamAssets: {
      clubId: activeRealClub.id,
      leagueId: activeRealClub.league?.id ?? null,
      leagueContext: activeRealClub.league,
      club: assets.clubs.get(activeRealClub.id) ?? null,
      league: activeRealClub.league ? assets.leagues.get(activeRealClub.league.id) ?? null : null,
    } } : {}),
    ...(clubContexts ? { clubContexts } : {}),
    ...(appearance?.number != null && appearance.number > 0 && lineup && displayClubId ? { realClubMatchShirt: { clubId: displayClubId, number: appearance.number, date: lineup.fixture.date } } : {}),
    ...(appearance?.position && lineup && displayClubId ? { realClubMatchPosition: { clubId: displayClubId, position: appearance.position, date: lineup.fixture.date } } : {}),
    ...(selected?.available ? { gameTeamReference: {
      version: selected.lastVersion, position: selected.position, club: selected.club,
      nationalTeams: selected.gameNationalTeams ?? [],
    } } : {}),
    id: player.id,
    eaId: player.externalId,
    slug: player.slug,
    name: player.name,
    imageUrl: player.imageUrl,
    dateOfBirth: player.dateOfBirth?.toISOString().slice(0, 10) ?? null,
    nationality: player.nationality,
    realMarketValue: readEconomicMarketValue(player, "SOURCE"),
    statistics: statistics.get(player.id) ?? [],
    eaCatalogClub: player.club ? { ...player.club, asset: assets.clubs.get(player.club.id) ?? null,
      league: player.club.league ? { ...player.club.league, asset: assets.leagues.get(player.club.league.id) ?? null } : null } : null,
    approvedCurrentClub: realClub ? { ...realClub, eaId: realClub.externalId, asset: assets.clubs.get(realClub.id) ?? null,
      league: { ...realClub.league, asset: assets.leagues.get(realClub.league.id) ?? null } } : null,
  }
}
