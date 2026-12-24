export type GameHistoryRow = { version: string | null; edition: string | null; sourceDate: string | null; observedAt: string; overall: number | null; position: string | null; available: boolean | null; kind: string }

/** Finite public projection. No endpoints, receipts, private payloads or inferred dates. */
export function ratingHistoryRow(row: { sourceContext: string; createdAt: Date; overall: number; primaryPosition: string }): GameHistoryRow | null {
  let source: Record<string, unknown>
  try { source = JSON.parse(row.sourceContext) } catch { return null }
  if (!source || typeof source !== 'object' || source.gameVersion !== 'FC27') return null
  return { version: typeof source.catalogVersion === 'string' ? source.catalogVersion.slice(0, 80) : null,
    edition: 'FC27', sourceDate: null, observedAt: row.createdAt.toISOString(), overall: row.overall,
    position: row.primaryPosition, available: null, kind: 'EA_RATINGS' }
}
