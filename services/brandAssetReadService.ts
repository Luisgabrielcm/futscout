import type {Prisma} from '../app/generated/prisma/client'
import { relationalReadClient } from './relationalRead.server'
import "server-only"

import { prisma } from "../lib/prisma"
import { brandAssetPublicationPolicyFromEnvironment, normalizeAssetReference, type AssetReference } from "../lib/assetPipeline"
import { OFFICIAL_LEAGUE_SOURCES, selectBrandIdentities } from "../lib/brackBrandSource"
import { PUNJAB_SOURCE } from "../lib/punjabBrandSource"
import { officialGameClubAsset } from "../lib/officialGameVisuals"
import { publishedGameBrand } from "../lib/sharedCatalogueVisuals"
import { gameLeagueAlternative } from "../lib/gameLeagueAlternatives"
import { concurrentCatalogueReads } from "../lib/concurrentCatalogueReads"

export type BrandAssetMaps = Readonly<{
  clubs: ReadonlyMap<string, AssetReference>
  leagues: ReadonlyMap<string, AssetReference>
}>

type BrandInput=Readonly<{
  clubIds?: readonly string[]
  leagueIds?: readonly string[]
  context?: "GAME" | "REAL"
}>
const pendingBrandReads=concurrentCatalogueReads<string,BrandAssetMaps>(128)
export function getBrandAssetsForEntities(input:BrandInput):Promise<BrandAssetMaps>{
  const normalized={...input,clubIds:[...new Set(input.clubIds??[])].sort(),leagueIds:[...new Set(input.leagueIds??[])].sort()}
  return pendingBrandReads(JSON.stringify([normalized.context,normalized.clubIds,normalized.leagueIds]),()=>readBrandAssets(normalized))
}
async function readBrandAssets(input:BrandInput): Promise<BrandAssetMaps> {
  const clubIds = [...new Set(input.clubIds ?? [])]
  const leagueIds = [...new Set(input.leagueIds ?? [])]
  if (!clubIds.length && !leagueIds.length) return { clubs: new Map(), leagues: new Map() }

  // Published Game artwork already has precedence over registry rows below.
  // Resolve it first, avoiding a redundant DB round trip on every card/page.
  const publishedClubs = new Map<string, AssetReference>()
  const publishedLeagues = new Map<string, AssetReference>()
  if (input.context === 'GAME') {
    for (const id of clubIds) { const asset=publishedGameBrand('club',id); if(asset)publishedClubs.set(id,asset) }
    for (const id of leagueIds) { const asset=publishedGameBrand('league',id); if(asset)publishedLeagues.set(id,asset) }
  }
  const registryClubs=clubIds.filter(id=>!publishedClubs.has(id))
  const registryLeagues=leagueIds.filter(id=>!publishedLeagues.has(id))
  const args = {
    where: {
      AND: [{ OR: [{ status: "VERIFIED" }, { entityType: "LEAGUE", entityId: { in: OFFICIAL_LEAGUE_SOURCES.map(source => source.entityId) } },
        { entityType: "CLUB", entityId: PUNJAB_SOURCE.entityId, provider: PUNJAB_SOURCE.provider }] }],
      OR: [
        ...(registryClubs.length ? [{ entityType: "CLUB" as const, entityId: { in: registryClubs } }] : []),
        ...(registryLeagues.length ? [{ entityType: "LEAGUE" as const, entityId: { in: registryLeagues } }] : []),
      ],
    },
    select: {
      entityType: true,
      entityId: true,
      provider: true,
      providerEntityId: true,
      status: true,
      assets: {
        // Include negative history: supported official leagues never recover through another provider.
        orderBy: { version: "desc" },
        select: {
          assetType: true,
          sourceUrl: true,
          storageUrl: true,
          contentHash: true,
          version: true,
          fetchedAt: true,
          rightsStatus: true,
          displayPolicy: true,
          operationalDecision: true,
          operationalAuthorizedAt: true,
          operationalDecisionRef: true,
          operatorRiskAccepted: true,
          riskAcceptedAt: true,
          riskAcceptedBy: true,
          riskReason: true,
          sourceTermsUrl: true,
          revocable: true,
          status: true,
        },
      },
    },
  } satisfies Prisma.BrandAssetIdentityFindManyArgs
  const joined=registryClubs.length||registryLeagues.length ? await relationalReadClient(registryClubs.length+registryLeagues.length) : undefined
  const identities = registryClubs.length||registryLeagues.length ? joined ? await joined.brandAssetIdentity.findMany({...args,relationLoadStrategy:'join'}) : await prisma.brandAssetIdentity.findMany(args) : []

  const clubs = new Map<string, AssetReference>()
  const leagues = new Map<string, AssetReference>()
  const publicationPolicy = brandAssetPublicationPolicyFromEnvironment()
  for (const identity of selectBrandIdentities(identities)) {
    const expectedType = identity.entityType === "CLUB" ? "CREST" : "LOGO"
    const asset = identity.assets.find(item => item.assetType === expectedType && item.status === "ACTIVE")
    if (!asset) continue
    const reference: AssetReference = {
      identity: {
        entityType: identity.entityType === "CLUB" ? "club" : "league",
        provider: identity.provider,
        providerEntityId: identity.providerEntityId,
        assetType: asset.assetType,
      },
      entityId: identity.entityId,
      sourceUrl: asset.sourceUrl,
      storageUrl: asset.storageUrl,
      contentHash: asset.contentHash,
      version: asset.version,
      fetchedAt: asset.fetchedAt.toISOString(),
      rightsStatus: asset.rightsStatus,
      displayPolicy: asset.displayPolicy,
      operationalDecision: asset.operationalDecision,
      operationalAuthorizedAt: asset.operationalAuthorizedAt?.toISOString() ?? null,
      operationalDecisionRef: asset.operationalDecisionRef,
      operatorRiskAccepted: asset.operatorRiskAccepted,
      riskAcceptedAt: asset.riskAcceptedAt?.toISOString() ?? null,
      riskAcceptedBy: asset.riskAcceptedBy,
      riskReason: asset.riskReason,
      sourceTermsUrl: asset.sourceTermsUrl,
      revocable: asset.revocable,
      publicationAllowedByServer: publicationPolicy.publicationEnabled &&
        !publicationPolicy.blockedProviders.has(identity.provider.trim().toLowerCase()) &&
        !publicationPolicy.blockedEntityIds.has(identity.entityId),
      status: asset.status,
    }
    const displayable = normalizeAssetReference(reference, publicationPolicy)
    if (!displayable) continue
    if (identity.entityType === "CLUB") clubs.set(identity.entityId, displayable)
    else leagues.set(identity.entityId, displayable)
  }
  if(input.context === 'GAME'){
    for(const [kind, ids, target] of [['club',clubIds,clubs],['league',leagueIds,leagues]] as const){
      for(const id of ids){
        const published = (kind==='club'?publishedClubs:publishedLeagues).get(id)
        if (published) {
          target.set(id, published)
          continue
        }
        if (target.has(id)) continue
        if (kind === 'club') {
          const crest = officialGameClubAsset({id})
          if (crest) target.set(id, crest)
          continue
        }
        const alternative = gameLeagueAlternative(id)
        if (!alternative) continue
        const logo = normalizeAssetReference({
          identity: { entityType: 'league', provider: 'fc27-reviewed-visual', providerEntityId: id, assetType: 'LOGO' },
          entityId: id, sourceUrl: alternative.sourceUrl, storageUrl: alternative.src,
          contentHash: alternative.sha256, version: 1, fetchedAt: alternative.verifiedAt,
          rightsStatus: 'APPROVED', displayPolicy: 'DISPLAY_ALLOWED', status: 'ACTIVE',
        }, publicationPolicy)
        if (logo) target.set(id, logo)
      }
    }
  }
  return { clubs, leagues }
}
