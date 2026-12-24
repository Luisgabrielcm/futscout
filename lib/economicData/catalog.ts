import { historicalBindings, historicalGroups, historicalPolicy } from './historicalReference'
import { DATASET_REFERENCE_POLICY, DATASET_REFERENCE_PROVIDER, datasetReferenceHashes, datasetReferenceSqlBindings } from './datasetReference'
import { Prisma } from "../../app/generated/prisma/client"
import { marketValueHeldPlayerIds, marketValueHeldEaIds, approvedReviewReferences } from './publicationHolds'
import { approvedEstimateHashes, SUPPLIER_NOTICE_POLICY } from './estimatePublication'
import { externalReferenceScope, EXTERNAL_REFERENCE_POLICY, EXTERNAL_REFERENCE_PROVIDER } from './externalReference'
import { catalogueDigest, indexedCatalogueReadsEnabled, indexedReferenceRows } from '../indexedCatalogueRead'

const indexed = indexedCatalogueReadsEnabled()
const historicalRows = indexed
  ? Prisma.sql`(${indexedReferenceRows('historical-value-v1', catalogueDigest(historicalBindings))}) AS h`
  : Prisma.sql`jsonb_to_recordset(${historicalBindings}::jsonb) AS h("playerId" text,"eaId" text,provider text,"contentHash" text)`
const datasetRows = indexed
  ? Prisma.sql`(${indexedReferenceRows('dataset-value-v1', catalogueDigest(datasetReferenceSqlBindings))}) AS ds`
  : Prisma.sql`jsonb_to_recordset(${datasetReferenceSqlBindings}::jsonb) AS ds("playerId" text,"eaId" text,"contentHash" text)`

const estimateEligibility = indexed
  ? Prisma.sql`s."contentHash" IN (SELECT "contentHash" FROM (${indexedReferenceRows('estimate-v1', catalogueDigest(JSON.stringify(approvedEstimateHashes)))}) AS estimate)`
  : Prisma.sql`s."contentHash"=ANY(${approvedEstimateHashes}::text[])`

// Mirrors readEconomicMarketValue: EUR, HIGH identity, explicit valid amount.
export function marketValueWhere(min?: number, max?: number, estimateHashes = approvedEstimateHashes): Prisma.PlayerWhereInput {
  return { externalId: { not: null }, OR: [{ NOT: { OR: [
    { id: { in: marketValueHeldPlayerIds } }, { externalId: { in: [...marketValueHeldEaIds, ''] } },
  ] } }, ...approvedReviewReferences.map(ref => ({ id: ref.playerId, externalId: ref.eaId,
    economicCurrents: { some: { field: 'MARKET_VALUE' as const,
      observation: { is: { state: { is: { provider: ref.provider, contentHash: ref.contentHash } } } } } } })),
  ], economicCurrents: { some: { field: "MARKET_VALUE", OR: [
    { observation: { is: { state: { is: { provider: 'LIVE_FOOTBALL' } } } } },
    { policyVersion: SUPPLIER_NOTICE_POLICY, observation: { is: { state: { is: { provider: 'FUTSCOUT_VALUE', contentHash: { in: estimateHashes } } } } } },
    ...historicalGroups.map(g => ({ policyVersion: historicalPolicy, observation: { is: { state: { is: { provider:g.provider,contentHash:{in:g.hashes} } } } } })),
    { policyVersion: DATASET_REFERENCE_POLICY, observation: { is: { state: { is: { provider: DATASET_REFERENCE_PROVIDER, contentHash: { in: datasetReferenceHashes } } } } } },
    { policyVersion: EXTERNAL_REFERENCE_POLICY, observation: { is: { state: { is: { provider: EXTERNAL_REFERENCE_PROVIDER, contentHash: { in: externalReferenceScope.map(r => r.contentHash) } } } } } },
  ], observation: { is: { state: { is: {
    field: "MARKET_VALUE", context: "REAL_WORLD", presence: "VALUE", status: "VALID",
    confidence: "HIGH", matchState: "MATCHED", currency: "EUR",
    amount: { gt: 0, gte: min ?? 0, lte: max ?? Number.MAX_SAFE_INTEGER },
  } } } } } } }
}

/** Preserve independent search, FC IQ, membership and attribute predicates. */
export function applyMarketValueWhere(where: Prisma.PlayerWhereInput, min?: number, max?: number, estimateHashes = approvedEstimateHashes): void {
  const existing = where.AND === undefined ? [] : Array.isArray(where.AND) ? where.AND : [where.AND]
  where.AND = [...existing, marketValueWhere(min, max, estimateHashes)]
}

// Send the complete allowlist as one PostgreSQL array. Only matching current
// hashes need bind parameters in the subsequent Prisma count and page query.
export function currentEstimateHashesSql(min?: number, max?: number) {
  return Prisma.sql`SELECT DISTINCT s."contentHash" FROM "PlayerEconomicCurrent" c
    JOIN "PlayerEconomicObservation" o ON o.id=c."observationId" AND o."playerId"=c."playerId" AND o.field=c.field
    JOIN "PlayerEconomicState" s ON s.id=o."stateId" AND s."playerId"=o."playerId" AND s.field=o.field
    WHERE c.field='MARKET_VALUE' AND c."policyVersion"=${SUPPLIER_NOTICE_POLICY}
      AND s.provider='FUTSCOUT_VALUE' AND s.currency='EUR' AND s.amount>0
      AND s.amount BETWEEN ${min ?? 0} AND ${max ?? Number.MAX_SAFE_INTEGER}
      AND ${estimateEligibility}`
}

// Scalar current lookup uses the existing (playerId, field) primary key.
export const marketValueSql = Prisma.sql`(SELECT s.amount FROM "PlayerEconomicCurrent" ec
  JOIN "PlayerEconomicObservation" o ON o.id=ec."observationId" AND o."playerId"=ec."playerId" AND o.field=ec.field
  JOIN "PlayerEconomicState" s ON s.id=o."stateId" AND s."playerId"=o."playerId" AND s.field=o.field
  WHERE ec."playerId"=p.id AND ec.field='MARKET_VALUE' AND s.field='MARKET_VALUE'
    AND s.context='REAL_WORLD' AND s.presence='VALUE' AND s.status='VALID'
    AND s.confidence='HIGH' AND s."matchState"='MATCHED' AND s.currency='EUR'
    AND ((ec."policyVersion"=${historicalPolicy} AND EXISTS (
      SELECT 1 FROM ${historicalRows}
      WHERE h."playerId"=p.id AND h."eaId"=p."externalId" AND h.provider=s.provider AND h."contentHash"=s."contentHash"))
      OR (s.provider=${DATASET_REFERENCE_PROVIDER} AND ec."policyVersion"=${DATASET_REFERENCE_POLICY} AND EXISTS (
      SELECT 1 FROM ${datasetRows}
      WHERE ds."playerId"=p.id AND ds."eaId"=p."externalId" AND ds."contentHash"=s."contentHash")) OR s.provider='LIVE_FOOTBALL' OR (s.provider='FUTSCOUT_VALUE' AND ec."policyVersion"=${SUPPLIER_NOTICE_POLICY}
      AND ${estimateEligibility}) OR
      (s.provider=${EXTERNAL_REFERENCE_PROVIDER} AND ec."policyVersion"=${EXTERNAL_REFERENCE_POLICY} AND
       (${Prisma.join(externalReferenceScope.map(r => Prisma.sql`(p.id=${r.playerId} AND p."externalId"=${r.eaId} AND s."contentHash"=${r.contentHash})`), ' OR ')})))
    AND NULLIF(p."externalId", '') IS NOT NULL
    AND ((p.id NOT IN (${Prisma.join(marketValueHeldPlayerIds)})
    AND p."externalId" NOT IN (${Prisma.join(marketValueHeldEaIds)})) OR
    (${approvedReviewReferences.length ? Prisma.join(approvedReviewReferences.map(ref => Prisma.sql`(p.id=${ref.playerId}
      AND p."externalId"=${ref.eaId} AND s.provider=${ref.provider} AND s."contentHash"=${ref.contentHash})`), ' OR ') : Prisma.sql`FALSE`}))
    AND s.amount > 0 AND s.amount <= 9007199254740991)`

export const economicBargainsSql = Prisma.sql`SELECT p.id FROM "Player" p
  JOIN "PlayerAttributes" a ON a."playerId"=p.id
  WHERE p."eaImportVisibility"='PUBLIC' AND p."officialOverall">=80 AND ${marketValueSql}<=50000000
  ORDER BY p."officialOverall" DESC,${marketValueSql} ASC,p.name ASC,p.id ASC LIMIT 4`
