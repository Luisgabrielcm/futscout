import 'server-only'
import { prisma } from '../lib/prisma'
import { withPrismaReadOnly } from '../lib/prismaReadOnly'
import { ratingHistoryRow, type GameHistoryRow } from '../lib/gameHistory'

export async function readPlayerGameHistory(slug: string) {
  return withPrismaReadOnly(prisma, async tx => {
    const player = await tx.player.findFirst({ where: { slug, eaImportVisibility: 'PUBLIC' }, select: { id: true, externalId: true, name: true } })
    if (!player) return null
    const snapshots = await tx.eaPlayerRatingSnapshot.findMany({ where: { playerId: player.id, externalId: player.externalId ?? '' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 50,
      select: { sourceContext: true, createdAt: true, overall: true, primaryPosition: true } })
    const ratings = snapshots.flatMap(row => { const value = ratingHistoryRow(row); return value ? [value] : [] })
    let roster: { version: string | null; edition: string; sourceDate: string | null; observedAt: string; kind: string }[] = []
    let changes: GameHistoryRow[] = []
    if (process.env.FUTSCOUT_EA_TRACKING_METADATA_READ_ENABLED === '1' && player.externalId) {
      // Current heads and their committed ancestry only. Bounded; no admin payload returned.
      const rows = await tx.$queryRaw<{ summary: { rosterVersion: string | null; edition: string; updatedAt: string | null; lastDetectedAt: string; kind: string }; state: { available: boolean; fields: { overall?: number; position?: string } } | null }[]>`
        WITH RECURSIVE history AS (
          SELECT p."id", p."payload", 0 AS depth FROM "EaRosterTrackingHead" h
          JOIN "EaRosterTrackingPublication" p ON p."id"=h."publicationId"
          WHERE p."payload"->'summary'->>'edition'='FC27' AND p."payload"->'summary'->>'processingScope'='MEN'
            AND p."payload"->'summary'->>'kind' IN ('SQUADS','EA_RATINGS')
          UNION ALL
          SELECT p."id", p."payload", h.depth+1 FROM history h
          JOIN "EaRosterTrackingPublication" p ON p."id"=h."payload"->>'parentId' WHERE h.depth<24
        ) SELECT jsonb_build_object('rosterVersion', "payload"->'summary'->'rosterVersion', 'edition', "payload"->'summary'->'edition', 'updatedAt', "payload"->'summary'->'updatedAt', 'lastDetectedAt', "payload"->'summary'->'lastDetectedAt', 'kind', "payload"->'summary'->'kind') AS summary,
          (SELECT jsonb_build_object('available', x->'available', 'fields', jsonb_build_object('overall', x->'fields'->'overall', 'position', x->'fields'->'position'))
           FROM jsonb_array_elements(COALESCE("payload"->'gameState'->'players','[]'::jsonb)) x
           WHERE x->>'eaId'=${player.externalId} LIMIT 1) AS state
        FROM history WHERE "payload"->'summary'->>'edition'='FC27' ORDER BY depth LIMIT 25`
      roster = rows.slice(0, 1).map(({ summary: s }) => ({ version: s.rosterVersion, edition: s.edition, sourceDate: s.updatedAt, observedAt: s.lastDetectedAt, kind: s.kind }))
      changes = rows.flatMap(({ summary: s, state }) => state ? [{ version: s.rosterVersion, edition: s.edition, sourceDate: s.updatedAt,
        observedAt: s.lastDetectedAt, overall: typeof state.fields.overall === 'number' ? state.fields.overall : null,
        position: typeof state.fields.position === 'string' ? state.fields.position : null, available: state.available, kind: s.kind }] : [])
    }
    return { name: player.name, rows: [...changes, ...ratings], roster: roster[0] ?? null }
  })
}
