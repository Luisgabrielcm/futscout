/** Classify by authenticated lineup links only. A suggested XI is never proof
 * of a starter, and an unlisted player is never automatically a substitute. */
export function clubRosterGroups<T extends {id:string}>(players:readonly T[],roles:{starters:readonly string[];substitutes:readonly string[]}){
  const starters=new Set(roles.starters),substitutes=new Set(roles.substitutes),seen=new Set<string>()
  const groups:{key:'starters'|'substitutes'|'remaining';players:T[]}[]=[{key:'starters',players:[]},{key:'substitutes',players:[]},{key:'remaining',players:[]}]
  for(const player of players){if(seen.has(player.id))continue;seen.add(player.id);groups[starters.has(player.id)?0:substitutes.has(player.id)?1:2].players.push(player)}
  return groups
}
