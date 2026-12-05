import{createHash}from'node:crypto'
import{readRealStatisticEvidence}from'./realStatisticEvidence'
const fields=['apiTeamId','apiLeagueId','season','teamName','teamLogoUrl','competitionName','competitionCountry','competitionLogoUrl','competitionFlagUrl','position','appearances','lineups','minutes','rating','goals','assists','shots','shotsOnTarget','passes','keyPasses','passAccuracy','tackles','interceptions','duels','duelsWon','dribbles','dribblesSuccess','foulsDrawn','foulsCommitted','yellowCards','redCards'].sort()
/** Same persisted scalar contract in writer and reader. A legacy upsert cannot
 * retain the old provenance grant after changing any source value. */
export function realStatisticDataHash(row:object){const data=row as Record<string,unknown>;return createHash('sha256').update(JSON.stringify(Object.fromEntries(fields.map(k=>[k,data[k]??null])))).digest('hex')}
export function verifyRealStatisticEvidence<T extends {id:string}>(row:T){const evidence=readRealStatisticEvidence(row.id);return!!evidence&&realStatisticDataHash(row)===evidence.dataSha256}
