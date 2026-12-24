export type PlayStyleSnapshot={edition:'FC27';rosterVersion:'1199';rosterDate:null}
type BoundStyle={playerId:string;code:string;level:string}
/** Opaque relation IDs bind the reviewed snapshot to this exact player, code
 * and level. A legacy update/replacement cannot silently retain the source
 * label for a different relation. The full evidence remains in the receipt. */
export function snapshotPlayStyleId(row:BoundStyle,evidenceSha256:string){
 if(!/^[a-zA-Z0-9-]+$/.test(row.playerId)||!/^[a-z0-9-]+$/.test(row.code)||!['normal','plus'].includes(row.level)||!/^[a-f0-9]{64}$/.test(evidenceSha256))throw Error('PLAYSTYLE_SNAPSHOT_BINDING_INVALID')
 return['fcp1199',row.playerId,row.code,row.level,evidenceSha256].join(':')
}
export function readPlayStyleSnapshot(row:BoundStyle&{id:string}):PlayStyleSnapshot|null{
 const p=row.id.split(':');if(p.length!==5||p[0]!=='fcp1199'||p[1]!==row.playerId||p[2]!==row.code||p[3]!==row.level||!/^[a-f0-9]{64}$/.test(p[4]))return null
 return{edition:'FC27',rosterVersion:'1199',rosterDate:null}
}
