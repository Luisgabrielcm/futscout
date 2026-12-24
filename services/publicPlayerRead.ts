import type { PrismaClient, Prisma } from '../app/generated/prisma/client'
/** Keep visibility inside the indexed slug lookup; avoid a separate round trip. */
export function readPublicPlayerBySlug<I extends Prisma.PlayerInclude>(db:Pick<PrismaClient,'player'>,slug:string,include:I){
 return db.player.findFirst({where:{slug,eaImportVisibility:'PUBLIC'},include})
}
