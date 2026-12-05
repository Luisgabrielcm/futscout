import "server-only"
import{verifyRealStatisticEvidence}from'../lib/realStatisticDigest.server'
import { canReadClubContexts } from "../lib/clubContextReadGate"
import { jointReadConfiguration } from "../lib/jointTransferContexts"

import { cache } from "react"
import { prisma } from "../lib/prisma"
import type { PlayerRealLifeProfile } from "../types/playerRealLife"
import { getBrandAssetsForEntities } from "./brandAssetReadService"
import { projectRealStatistics } from "../lib/realStatistics"
import { economicMarketValueReadSelect, readEconomicMarketValue } from "../lib/economicData/read"

// Share the profile read between the page and generateMetadata for one render.
export const getPlayerRealLifeBySlug = cache(async (slug: string): Promise<PlayerRealLifeProfile | null> => {
  const player = await prisma.player.findUnique({
    where: { slug },
    select: {
      id: true,
      externalId: true,
      eaImportVisibility: true,
      slug: true,
      name: true,
      imageUrl: true,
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
  })

  if (!player || player.eaImportVisibility !== "PUBLIC") return null
  const realClub = player.approvedCurrentClub?.approvedClub ?? null
  const joint = jointReadConfiguration(globalThis.process?.env) ? (await (await import("./jointTransferRead.server")).readJointTransferSelections([player.externalId])).get(player.externalId ?? "") : undefined
  const clubContexts = canReadClubContexts(player.externalId, globalThis.process?.env) ?
    await (await import("./playerClubContexts")).readPlayerClubContexts(player.externalId) : undefined
  const assets = await getBrandAssetsForEntities({
    clubIds: [player.club?.id, realClub?.id].filter((id): id is string => Boolean(id)),
    leagueIds: [player.club?.league?.id, realClub?.league.id].filter((id): id is string => Boolean(id)),
  })

  return {
    ...(joint ? { transferContexts: joint.views } : {}),
    ...(clubContexts ? { clubContexts } : {}),
    id: player.id,
    eaId: player.externalId,
    slug: player.slug,
    name: player.name,
    imageUrl: player.imageUrl,
    nationality: player.nationality,
    realMarketValue: readEconomicMarketValue(player, "SOURCE"),
    statistics: projectRealStatistics((player.realLifeStats ?? []).map(row=>({...row,evidenceVerified:verifyRealStatisticEvidence(row)}))),
    eaCatalogClub: player.club ? { ...player.club, asset: assets.clubs.get(player.club.id) ?? null,
      league: player.club.league ? { ...player.club.league, asset: assets.leagues.get(player.club.league.id) ?? null } : null } : null,
    approvedCurrentClub: realClub ? { ...realClub, asset: assets.clubs.get(realClub.id) ?? null,
      league: { ...realClub.league, asset: assets.leagues.get(realClub.league.id) ?? null } } : null,
  }
})
