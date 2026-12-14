import { Prisma } from "../app/generated/prisma/client"
import { realGamePolicyHash } from "./realGameProjection"
import { jointHash, jointReadIndexLimit, verifyJointReadIndex, type JointReadIndexEntry } from "./jointTransferContexts"

// PostgreSQL btrim's default character set differs from JavaScript trim.
const trimCharacters = "\u0009\u000a\u000b\u000c\u000d\u0020\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"

export type CompactJointIndex = {
  root: string; total: number; distinctIds: number; invalid: number; headers: JointReadIndexEntry[]
}

/** Authenticate the entire ordered index and return only requested headers in one MVCC snapshot.
 * Canonical key order, string escaping and UTF-8 bytes match jointHash; no stored root replaces pins.
 * Uses PostgreSQL's built-in sha256, without extensions, DDL or persistent caches.
 */
export function compactJointIndexSql(allIds: readonly string[], requestedIds: readonly string[]) {
  const scope = new Set(allIds)
  if (!allIds.length || allIds.length > jointReadIndexLimit || scope.size !== allIds.length ||
      allIds.some(id => !/^[1-9]\d{0,11}$/.test(id)) || !requestedIds.length ||
      new Set(requestedIds).size !== requestedIds.length || requestedIds.some(id => !scope.has(id)))
    throw Error("JOINT_APPROVED_INDEX_SCOPE_CHANGED")
  return Prisma.sql`WITH scoped AS (
    SELECT ea_id, ordinal FROM unnest(${[...allIds]}::text[]) WITH ORDINALITY AS ids(ea_id, ordinal)
  ), entries AS MATERIALIZED (
    SELECT q.ordinal, q.ea_id AS "eaId", s.version AS "selectionVersion", s."revisionId",
      s."decisionReference", r."contentHash" AS "payloadHash", r."rosterReferenceId" AS "snapshotId",
      e."contentHash" AS "snapshotHash",
      (p.id IS NULL OR p."eaImportVisibility"::text <> 'PUBLIC' OR r.id IS NULL OR e.id IS NULL OR
        r."eaPlayerId" IS DISTINCT FROM q.ea_id OR r."rosterReferenceId" IS DISTINCT FROM e.id OR
        q.ea_id !~ '^[1-9][0-9]{0,11}$' OR s.version IS NULL OR s.version < 1 OR
        coalesce(btrim(s."revisionId", ${trimCharacters}), '') = '' OR
        coalesce(btrim(s."decisionReference", ${trimCharacters}), '') = '' OR
        coalesce(btrim(r."rosterReferenceId", ${trimCharacters}), '') = '' OR
        coalesce(r."contentHash", '') !~ '^[a-f0-9]{64}$' OR
        coalesce(e."contentHash", '') !~ '^[a-f0-9]{64}$') AS invalid
    FROM scoped q
    LEFT JOIN "PlayerClubContextSelection" s ON s."eaPlayerId" = q.ea_id
    LEFT JOIN "Player" p ON p."externalId" = q.ea_id
    LEFT JOIN "PlayerClubContextRevision" r ON r.id = s."revisionId"
    LEFT JOIN "EaRosterReference" e ON e.id = r."rosterReferenceId"
  )
  SELECT count(*)::int AS total, count(DISTINCT "eaId")::int AS "distinctIds",
    (count(*) FILTER (WHERE invalid))::int AS invalid,
    pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to('{"entries":[' || coalesce(string_agg(
      '{"decisionReference":' || to_json("decisionReference")::text ||
      ',"eaId":' || to_json("eaId")::text ||
      ',"payloadHash":' || to_json("payloadHash")::text ||
      ',"revisionId":' || to_json("revisionId")::text ||
      ',"selectionVersion":' || "selectionVersion"::text ||
      ',"snapshotHash":' || to_json("snapshotHash")::text ||
      ',"snapshotId":' || to_json("snapshotId")::text || '}', ',' ORDER BY ordinal), '') ||
      '],"policyHash":' || to_json(${realGamePolicyHash}::text)::text || ',"version":2}', 'UTF8')), 'hex') AS root,
    coalesce(jsonb_agg(jsonb_build_object('eaId', "eaId", 'selectionVersion', "selectionVersion",
      'revisionId', "revisionId", 'decisionReference', "decisionReference", 'payloadHash', "payloadHash",
      'snapshotId', "snapshotId", 'snapshotHash', "snapshotHash") ORDER BY ordinal)
      FILTER (WHERE "eaId" = ANY(${[...requestedIds]}::text[])), '[]'::jsonb) AS headers
  FROM entries`
}

export function verifyCompactJointIndex(rows: CompactJointIndex[], allIds: readonly string[], requestedIds: readonly string[], expectedRoot: string) {
  const row = rows[0]
  if (rows.length !== 1 || !row || row.total !== allIds.length || row.distinctIds !== allIds.length || row.invalid !== 0)
    throw Error("JOINT_APPROVED_INDEX_SELECTIONS_CHANGED")
  if (!/^[a-f0-9]{64}$/.test(expectedRoot) || row.root !== expectedRoot) throw Error("JOINT_APPROVED_INDEX_CHANGED")
  const index = { version: 2 as const, policyHash: realGamePolicyHash, entries: row.headers }
  verifyJointReadIndex(index, requestedIds, jointHash(index))
  return new Map(row.headers.map(entry => [entry.eaId, entry]))
}
