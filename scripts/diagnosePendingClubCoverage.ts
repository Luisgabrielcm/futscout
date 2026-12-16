import { readFileSync } from "node:fs"
import { PrismaClient } from "../app/generated/prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"
import { realCompetitionLeagueForClub, competitionIdentityByRef } from "../lib/clubCompetitionIdentity"
import { clubCoverageDiagnosis } from "../lib/clubCoverageDiagnosis"
import { readPublishedClubCompetition } from "../services/clubCompetitionProjection"
import "./operationalEnv"

type Manifest = { providerLeagueId?: number; fetchedAt?: string; seasonStart?: string; seasonEnd?: string;
  editionState?: string; identityBinding?: { id: string; hash: string }; clubs?: { id: string; apiFootballId: number }[] }

async function main() {
  const args = process.argv.slice(2)
  if (args.length !== 2 || args[0] !== "--ids-file" || !process.env.DATABASE_URL) throw Error("Usage: --ids-file <private JSON array>; DATABASE_URL required")
  const parsed: unknown = JSON.parse(readFileSync(args[1], "utf8"))
  if (!Array.isArray(parsed) || !parsed.length || parsed.length > 100 ||
      parsed.some(id => typeof id !== "string" || !/^[a-z0-9]{1,64}$/.test(id)) || new Set(parsed).size !== parsed.length) {
    throw Error("CLUB_DIAGNOSIS_IDS_INVALID")
  }
  const ids = parsed as string[]
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })
  const now = new Date()
  try {
    const results = []
    for (const id of ids) {
      const result = await db.$transaction(async tx => {
        await tx.$executeRaw`SET TRANSACTION READ ONLY`
        const club = await tx.club.findUnique({ where: { id }, select: { id: true, slug: true, leagueId: true, apiFootballId: true, eaImportVisibility: true } })
        if (!club || club.eaImportVisibility !== "PUBLIC") return { id, reason: "CLUB_NOT_PUBLIC" }
        const leagueId = club.apiFootballId ? realCompetitionLeagueForClub(club.id, club.apiFootballId, club.leagueId, now) : club.leagueId
        const [identity, head] = await Promise.all([
          tx.brandAssetIdentity.findMany({ where: { entityType: "LEAGUE", entityId: leagueId, provider: "api-football", status: "VERIFIED" }, select: { providerEntityId: true } }),
          tx.clubCompetitionCurrent.findUnique({ where: { leagueId }, select: { publicationId: true, publication: { select: { manifest: true } } } }),
        ])
        const manifest = head?.publication?.manifest as Manifest | null
        const binding = manifest?.identityBinding ? competitionIdentityByRef(manifest.identityBinding) : null
        const member = Array.isArray(manifest?.clubs) ? manifest.clubs.find(row => row.id === id) : null
        const readable = club.apiFootballId ? !!(await readPublishedClubCompetition(tx, leagueId, id, club.apiFootballId, now)) : false
        const evidence = { teamId: club.apiFootballId, verifiedLeagueId: identity.length === 1 && /^[1-9]\d*$/.test(identity[0].providerEntityId) ? Number(identity[0].providerEntityId) : null,
          publicationId: head?.publicationId ?? null, memberTeamId: member?.apiFootballId ?? null,
          fetchedAt: manifest?.fetchedAt ?? null, seasonStart: manifest?.seasonStart ?? null, seasonEnd: manifest?.seasonEnd ?? null,
          editionState: manifest?.editionState ?? null, allowAfterSeasonEnd: binding?.allowCurrentAfterSeasonEnd === true, readable }
        return { id, slug: club.slug, leagueId, reason: clubCoverageDiagnosis(evidence, now),
          providerLeagueId: evidence.verifiedLeagueId, publicationId: evidence.publicationId,
          fetchedAt: evidence.fetchedAt }
      }, { isolationLevel: "RepeatableRead", maxWait: 5000, timeout: 12000 })
      results.push(result)
    }
    console.log(JSON.stringify({ kind: "club-coverage-diagnosis", observedAt: now.toISOString(), results }))
  } finally { await db.$disconnect() }
}

main().catch(error => { console.error(error instanceof Error ? error.message : "Coverage diagnosis failed"); process.exitCode = 1 })
