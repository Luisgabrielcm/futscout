import type { ClientBase } from 'pg'
import { fullCatalogueScalars } from '../lib/futscoutPotential/catalog'
import { catalogueDigest, type IndexedReferenceKind } from '../lib/indexedCatalogueRead'
import { nativePotentialJson } from '../lib/nativeFc27Profile.server'
import { verifiedEaCatalogueHash, type SelectedEaCatalog } from '../lib/selectedEaCatalog.server'
import { datasetReferenceSqlBindings } from '../lib/economicData/datasetReference'
import { approvedEstimateHashes } from '../lib/economicData/estimatePublication'
import { historicalBindings } from '../lib/economicData/historicalReference'

type Projection = {
  kind: 'player-v1' | IndexedReferenceKind
  digest: string
  payload: string
  payloadDigest: string
  rowCount: number
}

function reference(kind: IndexedReferenceKind, bytes: string) {
  const rows = JSON.parse(bytes) as Array<string | { playerId?: string; eaId?: string; provider?: string; contentHash?: string; potential?: number }>
  const unique = new Map(rows.map(row => {
    const cell = typeof row === 'string' ? { contentHash: row } : row
    const value = { player_id: cell.playerId ?? '', ea_id: cell.eaId ?? '', provider: cell.provider ?? '',
      content_hash: cell.contentHash ?? '', potential: cell.potential ?? null }
    const id = JSON.stringify([value.player_id, value.ea_id, value.provider, value.content_hash])
    return [id, value]
  }))
  const payload = JSON.stringify([...unique.values()])
  return { kind, digest: catalogueDigest(bytes), payload, payloadDigest: catalogueDigest(payload), rowCount: unique.size }
}

const insertPlayers = `INSERT INTO futscout_read.player (digest,e,i,b,a,o,p,c,f,u,s,t,n,g,d,h,m,r,j,k,v,w,x,y,z,q)
  SELECT $1, e,i,b,a,o,p,c,f,u,s,t,n,g,d,h,m,r,j,k,v,w,x,y,z,q
  FROM jsonb_to_recordset($2::jsonb) AS rows(e text,i text,b date,a boolean,o integer,p text,c text,f boolean,
    u integer,s text[],t text,n text,g text,d date,h boolean,m boolean,r double precision,j boolean,k text[],
    v integer,w integer,x integer,y integer,z integer,q integer)`

const insertReferences = `INSERT INTO futscout_read.reference (kind,digest,player_id,ea_id,provider,content_hash,potential)
  SELECT $1,$2,player_id,ea_id,provider,content_hash,potential
  FROM jsonb_to_recordset($3::jsonb) AS rows(player_id text,ea_id text,provider text,content_hash text,potential integer)`

async function ensureProjection(db: Pick<ClientBase, 'query'>, { kind, digest, payload, payloadDigest, rowCount }: Projection) {
  const inserted = await db.query(`INSERT INTO futscout_read.generation (kind,digest,payload_digest,row_count)
    VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`, [kind, digest, payloadDigest, rowCount])
  if (inserted.rowCount === 1) {
    const rows = kind === 'player-v1' ? await db.query(insertPlayers, [digest, payload])
      : await db.query(insertReferences, [kind, digest, payload])
    if (rows.rowCount !== rowCount) throw Error('CATALOGUE_PROJECTION_COUNT_MISMATCH')
  } else {
    const { rows: [existing] } = await db.query<{ payload_digest: string; row_count: number }>(
      'SELECT payload_digest,row_count FROM futscout_read.generation WHERE kind=$1 AND digest=$2', [kind, digest])
    if (existing?.payload_digest !== payloadDigest || existing.row_count !== rowCount)
      throw Error('CATALOGUE_PROJECTION_REBIND_DENIED')
  }
  return { kind, digest, rowCount, reused: inserted.rowCount === 0 }
}

/** Run on the existing administrative writer transaction, before admitting a candidate. */
export async function prepareIndexedCatalogue(db: Pick<ClientBase, 'query'>, selection: SelectedEaCatalog) {
  const digest = verifiedEaCatalogueHash(selection)
  const payload = fullCatalogueScalars(selection)
  const projections: Projection[] = [
    { kind: 'player-v1', digest, payload, payloadDigest: catalogueDigest(payload), rowCount: Object.keys(selection.players).length },
    reference('potential-v1', nativePotentialJson()),
    reference('historical-value-v1', historicalBindings),
    reference('dataset-value-v1', datasetReferenceSqlBindings),
    reference('estimate-v1', JSON.stringify(approvedEstimateHashes)),
  ]
  const results = []
  for (const projection of projections) results.push(await ensureProjection(db, projection))
  return results
}
