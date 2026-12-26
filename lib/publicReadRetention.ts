import type {PoolClient} from 'pg'

/** Derived cache only. Keep two days after expiry for diagnosis; journal,
 * source events and business data are never candidates for deletion. The
 * original readers can always rebuild expired generations after a rollback. */
export async function pruneExpiredPublicReadProjections(db:Pick<PoolClient,'query'>) {
  const result=await db.query(`DELETE FROM futscout_read.public_projection p USING (
    SELECT ctid FROM futscout_read.public_projection
    WHERE valid_until < clock_timestamp()-interval '2 days'
    ORDER BY valid_until LIMIT 200 FOR UPDATE SKIP LOCKED
  ) expired WHERE p.ctid=expired.ctid`)
  return result.rowCount??0
}
