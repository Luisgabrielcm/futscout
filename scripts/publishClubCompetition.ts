import "./operationalEnv"
import fs from "node:fs/promises"
import { Client } from "pg"
import type { PoolClient } from "pg"
import type { CompetitionBundle } from "../lib/clubCompetitionPublication"
import { publishClubCompetition, revertClubCompetition } from "../services/clubCompetitionPublication"

/** Administrative command, never imported by public rendering. No automatic retries. */
async function main() {
  const args = process.argv.slice(2)
  const mode = args.shift()
  const flags = new Map<string, string>()
  while (args.length) { const key=args.shift()!, value=args.shift(); if (!value || flags.has(key) || !["--bundle","--expected","--revision","--cluster-id","--database-oid","--receipt"].includes(key)) throw Error("INVALID_ARGUMENTS"); flags.set(key,value) }
  if (!["--publish","--reconcile","--revert"].includes(mode ?? "") || flags.size !== 6 || !/^\d+$/.test(flags.get("--revision")!) || !/^\d+$/.test(flags.get("--cluster-id")!) || !/^\d+$/.test(flags.get("--database-oid")!)) throw Error("EXPLICIT_PUBLICATION_PREFLIGHT_REQUIRED")
  if (!process.env.DIRECT_URL) throw Error("ADMINISTRATIVE_CONNECTION_REQUIRED")
  const bundle: CompetitionBundle = JSON.parse(await fs.readFile(flags.get("--bundle")!,"utf8"))
  const db = new Client({ connectionString: process.env.DIRECT_URL, connectionTimeoutMillis: 10000 })
  try {
    await db.connect()
    await db.query("BEGIN READ ONLY")
    const identity = await db.query('SELECT (pg_control_system()).system_identifier::text cluster,(SELECT oid::text FROM pg_database WHERE datname=current_database()) oid')
    if (identity.rows[0].cluster !== flags.get("--cluster-id") || identity.rows[0].oid !== flags.get("--database-oid")) throw Error("DATABASE_IDENTITY_MISMATCH")
    const current = await db.query('SELECT "publicationId",revision FROM "ClubCompetitionCurrent" WHERE "leagueId"=$1',[bundle.plan.leagueId])
    const receipt = await db.query('SELECT id,manifest,"previousPublicationId" FROM "ClubCompetitionPublication" WHERE id=$1',[`cp-${bundle.plan.contentHash}`])
    await db.query("ROLLBACK")
    const result = mode === "--reconcile" ? { status: "READ_ONLY_RECONCILIATION", current: current.rows[0] ?? null, recorded: receipt.rowCount === 1, expectedId: `cp-${bundle.plan.contentHash}` } :
      mode === "--revert" ? { status: "REVERTED", ...await revertClubCompetition(db as unknown as PoolClient,bundle.plan.leagueId,flags.get("--expected")!,Number(flags.get("--revision"))) } :
      await publishClubCompetition(db as unknown as PoolClient,bundle,flags.get("--expected")==="NONE"?null:flags.get("--expected")!,Number(flags.get("--revision")))
    // Exclusive creation prevents overwriting earlier receipts or uncertain outcomes.
    await fs.writeFile(flags.get("--receipt")!,JSON.stringify(result,null,2),{flag:"wx"})
    console.log(JSON.stringify({status:result.status}))
  } finally { await db.query("ROLLBACK").catch(()=>{}); await db.end() }
}
main().catch(error=>{
  const code=error instanceof Error && /^[A-Z_]+$/.test(error.message)?error.message:"PUBLICATION_OUTCOME_REQUIRES_READ_ONLY_RECONCILIATION"
  console.error(JSON.stringify({status:"STOPPED_NO_AUTOMATIC_RETRY",code}));process.exitCode=1
})
