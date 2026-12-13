/** API-Football IDs, never EA IDs or a fuzzy competition-name match.
 * Presentation only: the persisted source year remains the selection identity.
 * Calendar evidence and exceptions: docs/real-competition-season-labels.md.
 */
export type RealSeasonCalendar = 'CROSS_YEAR' | 'CALENDAR_YEAR' | 'SOURCE_YEAR'
const crossYear = new Set([2,3,5,39,48,61,66,78,81,140,143,848])
const calendarYear = new Set([1,4,10,103,528,531,556,667,1168])
// Qualifiers can identify a tournament edition, not its match/start year.
export function realSeasonCalendar(apiLeagueId?:number|null):RealSeasonCalendar {
  if(apiLeagueId!=null&&crossYear.has(apiLeagueId))return 'CROSS_YEAR'
  if(apiLeagueId!=null&&calendarYear.has(apiLeagueId))return 'CALENDAR_YEAR'
  return 'SOURCE_YEAR'
}
export function realSeasonLabel(rawYear:number|string,apiLeagueId?:number|null) {
  const raw=String(rawYear)
  if(!/^\d{4}$/.test(raw)||realSeasonCalendar(apiLeagueId)!=='CROSS_YEAR')return raw
  const year=Number(raw);if(year<1900||year>2098)return raw
  return raw+'/'+String(year+1).slice(-2)
}
export function realSeasonKey(row:{season:number;apiLeagueId:number|null}) {
  return row.season+':'+(realSeasonCalendar(row.apiLeagueId)==='CROSS_YEAR'?'CROSS_YEAR':'SOURCE_YEAR')
}
export function realSeasonOptions(rows:readonly {season:number;apiLeagueId:number|null}[]) {
  return [...new Map(rows.map(row=>[realSeasonKey(row),{key:realSeasonKey(row),sourceYear:row.season,label:realSeasonLabel(row.season,row.apiLeagueId),crossYear:realSeasonCalendar(row.apiLeagueId)==='CROSS_YEAR'}])).values()].sort((a,b)=>b.sourceYear-a.sourceYear||Number(b.crossYear)-Number(a.crossYear))
}
