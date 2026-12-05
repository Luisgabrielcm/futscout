/** Versioned identifiers written exclusively by the reviewed missing-only API
 * import. The source timestamp is not createdAt/updatedAt or match date. Full
 * source/data digests remain in the ID and durable operational receipt. Legacy
 * IDs intentionally provide no collection provenance or expanded-metric grant. */
export function readRealStatisticEvidence(id:string){
 const match=/^afstats-v1:(\d{13}):([1-9]\d*):([a-f0-9]{64}):([a-f0-9]{64})$/.exec(id)
 if(!match)return null
 const date=new Date(Number(match[1]));if(!Number.isFinite(date.getTime())||date.getUTCFullYear()<2020||date.getUTCFullYear()>2100)return null
 return{observedAt:date.toISOString(),apiPlayerId:Number(match[2]),sourceSha256:match[3],dataSha256:match[4],coverage:'partial' as const}
}
