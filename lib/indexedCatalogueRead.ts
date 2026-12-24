import { createHash } from "node:crypto"
import { Prisma } from "../app/generated/prisma/client"

export type IndexedReferenceKind = "potential-v1" | "historical-value-v1" | "dataset-value-v1" | "estimate-v1"

export function catalogueDigest(bytes: string) {
  return createHash("sha256").update(bytes).digest("hex")
}

export function indexedCatalogueReadsEnabled(env: Readonly<Record<string, string | undefined>> = process.env) {
  const override = env.FUTSCOUT_INDEXED_CATALOGUE_READS
  return override === undefined ? env.VERCEL_ENV === "production" : override === "1"
}

export function indexedReferenceRows(kind: IndexedReferenceKind, digest: string) {
  return Prisma.sql`SELECT player_id AS "playerId", ea_id AS "eaId", provider,
      content_hash AS "contentHash", potential
    FROM futscout_read.reference
    WHERE kind=${kind} AND digest=(SELECT futscout_read.require_generation(${kind},${digest}))`
}
