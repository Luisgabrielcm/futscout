import { projectPublicRead,publicRootProofScope } from './publicReadProjection.server'
import "server-only"
import { cache } from "react"
import { concurrentCatalogueReads } from "../lib/concurrentCatalogueReads"
import { Prisma } from "../app/generated/prisma/client"
import { prisma } from "../lib/prisma"
import { selectedEaCatalog } from "../lib/selectedEaCatalog.server"
import { selectedCatalogueJoin } from "../lib/futscoutPotential/catalog"
import type { JointSelection } from "./jointTransferRead.server"
import { jointReadConfiguration } from "../lib/jointTransferContexts"
import { calculateClubRating } from "../lib/clubRating"
import { readCatalogueQuery } from "../lib/prismaReadOnly"

export type ClubCatalogueContext = "GAME" | "REAL"
type Member = { id: string; externalId: string | null; clubId: string | null; position: string; overall: number }
type Membership = { playerIds: string[]; rating: ReturnType<typeof calculateClubRating> }
type Catalogue = NonNullable<ReturnType<typeof selectedEaCatalog>>

const nativeClubIndexes = new WeakMap<Catalogue, Map<string, string[]>>()

export function nativeClubPlayerIds(selection: Catalogue, eaClubId: string) {
  let clubs = nativeClubIndexes.get(selection)
  if (!clubs) {
    clubs = new Map()
    for (const row of Object.values(selection.players)) {
      if (!row.available || row.gameFreeAgent || !row.club) continue
      const ids = clubs.get(row.club.eaId)
      if (ids) ids.push(row.playerId)
      else clubs.set(row.club.eaId, [row.playerId])
    }
    nativeClubIndexes.set(selection, clubs)
  }
  return clubs.get(eaClubId) ?? []
}

function indexClubs(rows: Member[]) {
  const grouped = new Map<string, Member[]>()
  for (const player of rows) {
    if (!player.clubId) continue
    const roster = grouped.get(player.clubId) ?? []
    roster.push(player)
    grouped.set(player.clubId, roster)
  }
  const clubs = new Map<string, Membership>()
  for (const [clubId, roster] of grouped) {
    const positions = new Map<string, { position: string; count: number; totalOverall: number }>()
    for (const { position, overall } of roster) {
      if (!Number.isInteger(overall) || overall < 0 || overall > 99) continue
      const row = positions.get(position) ?? { position, count: 0, totalOverall: 0 }
      row.count++
      row.totalOverall += overall
      positions.set(position, row)
    }
    clubs.set(clubId, { playerIds: roster.map(member => member.id),
      rating: calculateClubRating([...positions.values()], roster.length) })
  }
  return clubs
}

export const readDirectoryJointSelections = cache(async (): Promise<Map<string, JointSelection>> =>
  jointReadConfiguration(process.env)
    ? readCatalogueQuery(async () => (await import("./jointTransferRead.server")).readJointTransferSelections())
    : new Map())

const readConcurrentMembership = concurrentCatalogueReads<ClubCatalogueContext, Map<string, Membership>>(2)
const readConcurrentClub = concurrentCatalogueReads<string, Membership | undefined>(64)

export const getClubMembershipIndex = cache((context: ClubCatalogueContext) =>
  projectPublicRead('clubs:membership',[context],()=>readConcurrentMembership(context, () => readClubMembershipIndex(context))))

function readSelectedClubMembers(selection: Catalogue, clubIds?: string[], playerIds?: string[]) {
  return readCatalogueQuery(() => prisma.$queryRaw<Member[]>`
    SELECT p.id,p."externalId",c.id AS "clubId",COALESCE(sel.position,p.position) AS position,
      COALESCE(sel.overall,p."officialOverall") AS overall
    FROM "Player" p ${selectedCatalogueJoin(selection, "clubs", playerIds)}
    JOIN "Club" c ON c."externalId"=sel.club AND c."eaImportVisibility"='PUBLIC'
    WHERE p."eaImportVisibility"='PUBLIC' AND sel.available AND NOT sel."freeAgent"
    ${clubIds ? Prisma.sql`AND c.id=ANY(${clubIds}::text[])` : Prisma.empty}
    ${playerIds ? Prisma.sql`AND p.id=ANY(${playerIds}::text[])` : Prisma.empty}
  `)
}

export const getClubMembership = cache(async (context: ClubCatalogueContext, clubId: string) => {
  const selection = context === "GAME" ? selectedEaCatalog() : null
  if (!selection) return (await getClubMembershipIndex(context)).get(clubId)
  return readConcurrentClub(clubId, async () => {
    const club = await readCatalogueQuery(() => prisma.club.findUnique({
      where: { id: clubId, eaImportVisibility: "PUBLIC" }, select: { externalId: true },
    }))
    if (!club?.externalId) return undefined
    const playerIds = nativeClubPlayerIds(selection, club.externalId)
    if (!playerIds.length) return undefined
    return indexClubs(await readSelectedClubMembers(selection, [clubId], playerIds)).get(clubId)
  })
})

export async function getVisibleGameClubMembership(selection: Catalogue, clubs: { id: string; externalId: string | null }[]) {
  const playerIds = clubs.flatMap(club => club.externalId ? nativeClubPlayerIds(selection, club.externalId) : [])
  if (!playerIds.length) return new Map<string, Membership>()
  return indexClubs(await readSelectedClubMembers(selection, clubs.map(club => club.id), playerIds))
}

async function readClubMembershipIndex(context: ClubCatalogueContext) {
  if (context === "GAME") {
    const selection = selectedEaCatalog()
    const rows = selection ? await readSelectedClubMembers(selection) : await readCatalogueQuery(() => prisma.$queryRaw<Member[]>`
      SELECT p.id,p."externalId",c.id AS "clubId",p.position,p."officialOverall" AS overall
      FROM "Player" p JOIN "Club" c ON c.id=p."clubId" AND c."eaImportVisibility"='PUBLIC'
      WHERE p."eaImportVisibility"='PUBLIC'
    `)
    return indexClubs(rows)
  }

  const [joint, players] = await Promise.all([
    publicRootProofScope()?(await import('./publicMembershipDirectory.server')).readPublicMembershipDirectory():readDirectoryJointSelections(),
    readCatalogueQuery(() => prisma.$queryRaw<Member[]>(Prisma.sql`
      SELECT p.id,p."externalId",c.id AS "clubId",p.position,p."officialOverall" AS overall
      FROM "Player" p
      LEFT JOIN "PlayerApprovedCurrentClub" a ON a."playerId"=p.id
      LEFT JOIN "Club" c ON c.id=a."approvedClubId" AND c."eaImportVisibility"='PUBLIC'
      WHERE p."eaImportVisibility"='PUBLIC'
    `)),
  ])
  return indexClubs(players.map(player => {
    const view = player.externalId ? joint.get(player.externalId)?.views.real : null
    return view ? { ...player, clubId: view.clubState === "CLUB" ? view.playingClub?.id ?? null : null } : player
  }))
}
