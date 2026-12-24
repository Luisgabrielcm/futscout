import rows from './recoveredClubCrests.json'
export function recoveredClubCrest(clubId?:string|null,hasReference=false,env:Readonly<Record<string,string|undefined>>=process.env) {
  if(hasReference||!clubId||env.VERCEL_ENV!=='preview'||env.FUTSCOUT_RECOVERED_BRANDS_PREVIEW!=='1'||env.BRAND_ASSET_PUBLICATION_ENABLED!=='true')return undefined
  if((env.BRAND_ASSET_BLOCKED_ENTITY_IDS??'').split(',').map(x=>x.trim()).includes(clubId))return undefined
  return rows.find(r=>r.clubId===clubId)
}
