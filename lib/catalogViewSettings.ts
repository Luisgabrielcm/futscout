export const CATALOG_DEFAULT_COLUMNS=['position','age','club','overall','potential','market','salary']
export const CATALOG_COLUMNS=['position','age','nationality','club','league','overall','potential','market','salary','contract'] as const
export function parseCatalogView(raw:string){try{const value=JSON.parse(raw);return{view:value.view==='list'?'list':'cards',columns:Array.isArray(value.columns)?CATALOG_COLUMNS.filter(c=>value.columns.includes(c)):CATALOG_DEFAULT_COLUMNS}}catch{return{view:'cards',columns:CATALOG_DEFAULT_COLUMNS}}}
export function serializedCatalogView(raw:unknown){if(typeof raw!=='string'||raw.length>2000)return undefined;return JSON.stringify(parseCatalogView(raw))}
