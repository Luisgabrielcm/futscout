export const CLUB_COMPETITION_SYNC = { providerCallsPerRun: 4, busyIntervalMs: 60*60*1000, quietIntervalMs: 6*60*60*1000, maxDailyCallsPerLeague: 96 } as const
/** Polling job policy, never invoked by public rendering. Snapshot scores are not a live feed. */
export function clubCompetitionSyncDue(input:{fetchedAt:Date|null;fixtures:readonly {date:string;status:string}[];now:Date;seasonEnd:string;verifiedFinal?:boolean}) {
  const day=input.now.toISOString().slice(0,10)
  if(day>input.seasonEnd&&!input.verifiedFinal)return {due:false,reason:"SEASON_REVIEW_REQUIRED",intervalMs:null}
  const busy=input.fixtures.some(row=>row.date.slice(0,10)===day||["1H","HT","2H","ET","BT","P","SUSP","INT","LIVE"].includes(row.status))
  const intervalMs=busy?CLUB_COMPETITION_SYNC.busyIntervalMs:CLUB_COMPETITION_SYNC.quietIntervalMs
  return {due:input.fetchedAt===null||input.now.getTime()-input.fetchedAt.getTime()>=intervalMs,reason:busy?"MATCHDAY_HOURLY":"QUIET_SIX_HOURLY",intervalMs}
}
