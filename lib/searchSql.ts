import {Prisma} from '../app/generated/prisma/client'
import {normalizeSearch,searchTokens} from './searchNormalization'
/** Bound constants and values only; no user-provided identifiers or SQL fragments. */
export function foldSearchSql(expression:Prisma.Sql){return Prisma.sql`regexp_replace(replace(translate(lower(regexp_replace(normalize(COALESCE(${expression},''),NFKD),${'[\u0300-\u036f\u00ad]'},'','g')),'øłđ','old'),'ß','ss'),'[^[:alnum:]]+',' ','g')`}
export function searchNameSql(expression:Prisma.Sql,query:string){
 const words=searchTokens(query)
 if(!words.length)return Prisma.sql`FALSE`
 const field=foldSearchSql(expression)
 return Prisma.sql`(${Prisma.join(words.map(word=>Prisma.sql`(' '||${field}) LIKE ${'% '+word+'%'}`),' AND ')})`
}
export const exactSearchSql=(expression:Prisma.Sql,query:string)=>Prisma.sql`trim(${foldSearchSql(expression)})=${normalizeSearch(query)}`
export function searchRankSql(expression:Prisma.Sql,query:string){
 const words=searchTokens(query),value=normalizeSearch(query),field=foldSearchSql(expression)
 if(!words.length)return Prisma.sql`0`
 return Prisma.sql`CASE WHEN trim(${field})=${value} THEN 4
 WHEN ${Prisma.join(words.map(word=>Prisma.sql`(' '||${field}||' ') LIKE ${'% '+word+' %'}`),' AND ')} THEN 3
 WHEN trim(${field}) LIKE ${value+'%'} THEN 2
 WHEN ${searchNameSql(expression,query)} THEN 1 ELSE 0 END`
}
