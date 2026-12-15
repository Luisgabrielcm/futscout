import "./operationalEnv"
import fs from "node:fs/promises"
import { Client } from "pg"
import type { PoolClient } from "pg"
import { approvedCompetitionIdentity } from "../lib/clubCompetitionIdentity"
import { clubCompetitionSyncDue, CLUB_COMPETITION_SYNC } from "../lib/clubCompetitionSync"
import { prepareCompetitionPublication } from "../lib/clubCompetitionPublication"
import { fetchClubCompetitionSource } from "./auditClubCompetitionSource"
import { publishClubCompetition } from "../services/clubCompetitionPublication"

/** Prepared job only: no public route/cron entry, disabled unless explicitly armed. */
async function main(){
  if(process.argv.slice(2).join(" ")==="--plan") {console.log(JSON.stringify({enabled:false,league:140,season:2026,...CLUB_COMPETITION_SYNC}));return}
  if(process.argv.slice(2).join(" ")!=="--run"||process.env.FUTSCOUT_CLUB_COMPETITION_JOB_ENABLED!=="1")throw Error("COMPETITION_JOB_DISABLED")
  if(!process.env.DIRECT_URL||!process.env.API_FOOTBALL_KEY||!process.env.FUTSCOUT_CLUB_JOB_CLUSTER_ID||!process.env.FUTSCOUT_CLUB_JOB_DATABASE_OID)throw Error("COMPETITION_JOB_PREFLIGHT_REQUIRED")
  const dir="audit/output/club-competition-sync"
  const files: string[]=await fs.readdir(dir).catch((error:NodeJS.ErrnoException)=>{if(error.code==="ENOENT")return [];throw error})
  if(files.some(file=>file.endsWith(".intent.json")&&!files.includes(file.replace(".intent.json",".receipt.json"))))throw Error("COMPETITION_PENDING_INTENT_RECONCILIATION_REQUIRED")
  const binding=approvedCompetitionIdentity("cmt94rzm4000b5gucw3hp7cx7",140,2026)!
  const db=new Client({connectionString:process.env.DIRECT_URL,connectionTimeoutMillis:10000})
  try{
    await db.connect()
    const lock=await db.query("SELECT pg_try_advisory_lock(hashtextextended($1,0)) locked",[`club-competition-job:${binding.leagueId}`])
    if(!lock.rows[0].locked)throw Error("COMPETITION_JOB_ALREADY_RUNNING")
    await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY")
    const physical=await db.query('SELECT (pg_control_system()).system_identifier::text cluster,(SELECT oid::text FROM pg_database WHERE datname=current_database()) oid')
    if(physical.rows[0].cluster!==process.env.FUTSCOUT_CLUB_JOB_CLUSTER_ID||physical.rows[0].oid!==process.env.FUTSCOUT_CLUB_JOB_DATABASE_OID)throw Error("DATABASE_IDENTITY_MISMATCH")
    const league=(await db.query('SELECT id,country FROM "League" WHERE id=$1',[binding.leagueId])).rows[0]
    const clubs=(await db.query('SELECT id,slug,"externalId","leagueId","apiFootballId" FROM "Club" WHERE id=ANY($1::text[]) AND "eaImportVisibility"=\'PUBLIC\' ORDER BY id',[binding.members.map(m=>m.clubId)])).rows
    const head=(await db.query('SELECT "publicationId",revision FROM "ClubCompetitionCurrent" WHERE "leagueId"=$1',[binding.leagueId])).rows[0]
    let previousFetchedAt:Date|null=null,fixtures:{date:string;status:string}[]=[]
    if(head?.publicationId){const previous=(await db.query('SELECT manifest,"sourceEvidence"->\'fixtures\'->\'response\' payload FROM "ClubCompetitionPublication" WHERE id=$1',[head.publicationId])).rows[0];if(!previous)throw Error("COMPETITION_PREVIOUS_RECEIPT_INVALID");previousFetchedAt=new Date(previous.manifest.fetchedAt);fixtures=previous.payload.map((row:{fixture:{date:string;status:{short:string}}})=>({date:row.fixture.date,status:row.fixture.status.short}))}
    await db.query("ROLLBACK")
    const due=clubCompetitionSyncDue({fetchedAt:previousFetchedAt,fixtures,now:new Date(),seasonEnd:binding.seasonEnd})
    if(!due.due){console.log(JSON.stringify({status:due.reason}));return}
    const source=await fetchClubCompetitionSource(process.env.API_FOOTBALL_KEY,140,2026)
    const bundle=prepareCompetitionPublication({leagueId:binding.leagueId,leagueCountry:league.country,providerLeagueId:140,season:2026,fetchedAt:new Date(),clubs,...source})
    await fs.mkdir(dir,{recursive:true})
    const serialized=JSON.stringify(bundle)
    if(serialized.includes(process.env.API_FOOTBALL_KEY))throw Error("SOURCE_PAYLOAD_UNSAFE")
    await fs.writeFile(`${dir}/${bundle.plan.contentHash}.bundle.json`,serialized,{flag:"wx"})
    // Exclusive intent survives an uncertain COMMIT. Never retry automatically.
    const intent=`${dir}/${bundle.plan.contentHash}.intent.json`
    await fs.writeFile(intent,JSON.stringify({planHash:bundle.plan.contentHash,expected:head?.publicationId??null,revision:head?.revision??0}),{flag:"wx"})
    const receipt=await publishClubCompetition(db as unknown as PoolClient,bundle,head?.publicationId??null,head?.revision??0)
    await fs.writeFile(`${dir}/${bundle.plan.contentHash}.receipt.json`,JSON.stringify(receipt),{flag:"wx"});console.log(JSON.stringify({status:receipt.status}))
  }finally{await db.query("ROLLBACK").catch(()=>{});await db.end()}
}
main().catch(error=>{const code=error instanceof Error&&/^[A-Z0-9_]+$/.test(error.message)?error.message:"COMPETITION_JOB_RECONCILIATION_REQUIRED";console.error(JSON.stringify({status:"STOPPED_NO_RETRY",code}));process.exitCode=1})
