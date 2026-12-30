/** Literal lexical matching: accents/case are presentation, % and _ are not wildcards. */
export function normalizeSearch(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f\u00ad]/g,'').toLowerCase().replace(/ß/g,'ss').replace(/ø/g,'o').replace(/ł/g,'l').replace(/đ/g,'d')
    .replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ')
}
export const searchTokens=(value:string)=>[...new Set(normalizeSearch(value).split(' ').filter(Boolean))]
export function searchRelevance(label:string,query:string):number {
  const name=normalizeSearch(label),q=normalizeSearch(query)
  if(!q)return 0
  if(name===q)return 4
  const words=searchTokens(label),tokens=searchTokens(query)
  if(tokens.every(token=>words.includes(token)))return 3
  if(name.startsWith(q))return 2
  return tokens.every(token=>words.some(word=>word.startsWith(token)))?1:0
}
