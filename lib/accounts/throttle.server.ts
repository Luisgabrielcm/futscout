import { createHash,randomUUID } from 'node:crypto'
import type { AccountDatabase } from './database.server'

export async function consumeAccountRate(db:AccountDatabase,secret:string,key:string,rule:{window:number;max:number},now=Date.now()) {
  const hash=createHash('sha256').update(secret+'\0'+key).digest('hex'),id=randomUUID(),start=BigInt(now-rule.window*1000),stamp=BigInt(now),max=rule.max+1
  const [row]=await db.$queryRaw<{count:number;lastRequest:bigint}[]>`
    INSERT INTO "RateLimit" (id,key,count,"lastRequest") VALUES (${id},${hash},1,${stamp})
    ON CONFLICT(key) DO UPDATE SET count=CASE WHEN "RateLimit"."lastRequest"<=${start} THEN 1 ELSE LEAST("RateLimit".count+1,${max}) END,
    "lastRequest"=CASE WHEN "RateLimit"."lastRequest"<=${start} THEN ${stamp} ELSE "RateLimit"."lastRequest" END
    RETURNING count,"lastRequest"`
  return {allowed:row.count<=rule.max,retryAfter:row.count<=rule.max?null:Math.max(1,Math.ceil((Number(row.lastRequest)+rule.window*1000-now)/1000))}
}
