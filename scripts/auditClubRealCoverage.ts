import "./operationalEnv"
import { PrismaClient } from "../app/generated/prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"
import { summarizeClubRealCoverage } from "../lib/clubRealCoverage"

async function main() {
  if (process.argv.slice(2).join(" ") !== "--read-only") throw new Error("Pass --read-only explicitly")
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error("DATABASE_URL is required")
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })
  try {
    const clubs = await db.$transaction(async tx => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`
      return tx.club.findMany({
        where: { eaImportVisibility: "PUBLIC" },
        select: { id: true, slug: true, apiFootballId: true, league: { select: { id: true, slug: true } } },
        orderBy: { id: "asc" },
      })
    }, { isolationLevel: "RepeatableRead", maxWait: 5000, timeout: 30000 })
    console.log(JSON.stringify({ kind: "club-real-coverage", ...summarizeClubRealCoverage(clubs) }))
  } finally { await db.$disconnect() }
}

main().catch(error => { console.error(error instanceof Error ? error.message : "Coverage audit failed"); process.exitCode = 1 })
