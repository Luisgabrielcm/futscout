/** Label only; source year and exact season identity remain unchanged. */
export function clubCompetitionEdition(season:number,start:string,end:string) {
 const a=/^(\d{4})-\d{2}-\d{2}$/.exec(start),b=/^(\d{4})-\d{2}-\d{2}$/.exec(end)
 if(!a||!b||Number(a[1])!==season||!Number.isFinite(Date.parse(start))||!Number.isFinite(Date.parse(end))||new Date(start).toISOString().slice(0,10)!==start||new Date(end).toISOString().slice(0,10)!==end||end<start)throw Error('COMPETITION_EDITION_DATES_INVALID')
 if(Number(b[1])===season)return String(season)
 if(Number(b[1])===season+1)return `${season}/${String(season+1).slice(-2)}`
 throw Error('COMPETITION_EDITION_DATES_INVALID')
}
