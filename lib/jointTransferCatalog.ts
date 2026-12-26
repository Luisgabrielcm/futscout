import { Prisma } from "../app/generated/prisma/client"
import type { GetPlayersParams } from "./playerCatalogParams"
import { nationalitySearchAliases } from "./nationalitySearch"
import type { JointTransferPayload } from "./jointTransferContexts"
import { selectedGameMembership, projectedGameClub } from "./realGameProjection"
import type {DirectoryJointSelection,DirectoryMembership} from './publicMembershipProjection'

/** The same selected IDs drive Prisma count/rows and SQL economic ordering before pagination. */
export function jointCatalogFilter(payloads: readonly JointTransferPayload[], params: GetPlayersParams, scope?: { clubId?: string; publicSearch?: boolean }, projectedEaIds: ReadonlySet<string> = new Set(), pendingGameLoans: ReadonlySet<string> = new Set(), activeLoans: ReadonlySet<string> = new Set()) {
  const context = params.membershipContext ?? "GAME"
  const selected = payloads.map(p => {
    const projected = context === "GAME" && projectedEaIds.has(p.eaPlayerId)
    const member = context === "GAME" ? selectedGameMembership(p, projected, pendingGameLoans.has(p.eaPlayerId)) : p.jointTransfer.real
    return { eaId: p.eaPlayerId, member: projected && member ? { ...member, club: projectedGameClub(member.club), parentClub: projectedGameClub(member.parentClub) } : member }
  }).filter(r => r.member !== null)
  const excluded = context === "GAME" ? payloads.filter(p => !p.gameClubSnapshot && projectedEaIds.has(p.eaPlayerId) && !pendingGameLoans.has(p.eaPlayerId) &&
    p.jointTransfer.futscoutProjection?.status === "READY" && p.jointTransfer.futscoutProjection.representation === "EXCLUDED").map(p => p.eaPlayerId) : []
  return membershipCatalogFilter(selected,excluded,params,scope,activeLoans)
}

export function jointDirectoryCatalogFilter(rows:readonly DirectoryJointSelection[],params:GetPlayersParams,scope?:{clubId?:string;publicSearch?:boolean}) {
  const context=params.membershipContext??'GAME'
  const selected=rows.map(row=>({eaId:row.eaId,member:context==='GAME'?row.game:row.real})).filter(row=>row.member!==null)
  const excluded=context==='GAME'?rows.filter(row=>row.excludedGame).map(row=>row.eaId):[]
  const active=new Set(rows.filter(row=>{const loan=context==='GAME'?row.views.game?.loanStatus:row.views.real?.loanStatus;return loan==='ACTIVE'||loan==='ACTIVE_IN_SNAPSHOT'}).map(row=>row.eaId))
  return membershipCatalogFilter(selected,excluded,params,scope,active)
}

function membershipCatalogFilter(selected:readonly {eaId:string;member:DirectoryMembership|null}[],excluded:string[],params:GetPlayersParams,scope:{clubId?:string;publicSearch?:boolean}|undefined,activeLoans:ReadonlySet<string>) {
  const context=params.membershipContext??'GAME',overrides=selected.map(row=>row.eaId)
  const where:Prisma.PlayerWhereInput[]=[],sql:Prisma.Sql[]=[]
  if (excluded.length) {
    where.push({ OR: [{ externalId: null }, { externalId: { notIn: excluded } }] })
    sql.push(Prisma.sql`(p."externalId" IS NULL OR p."externalId" NOT IN (${Prisma.join(excluded)}))`)
  }
  // Keep the parameter bound, but expose a relation so PostgreSQL can hash
  // catalogue-sized membership sets instead of comparing the array per row.
  const ids = (values: string[]) => values.length ? Prisma.sql`p."externalId" IN (SELECT unnest(${values}::text[]))` : Prisma.sql`FALSE`
  const outside = overrides.length ? Prisma.sql`(p."externalId" IS NULL OR NOT ${ids(overrides)})` : Prisma.sql`TRUE`
  const outsideWhere: Prisma.PlayerWhereInput = { OR: [{ externalId: null }, { externalId: { notIn: overrides } }] }
  const membershipBounds: string[][] = [], legacyBounds: Prisma.PlayerWhereInput[] = []
  let legacyAllowed = true, nameSearch: Prisma.PlayerWhereInput[] | undefined, clubSearch: Set<string> | undefined
  let legacySearch: Prisma.PlayerWhereInput | undefined
  const matching = (f: (m: NonNullable<typeof selected[number]["member"]>) => boolean) => selected.filter(r => f(r.member!)).map(r => r.eaId)
  const bound = (values: string[], legacyWhere?: Prisma.PlayerWhereInput, legacySql?: Prisma.Sql) => {
    membershipBounds.push(values)
    if (legacyWhere) legacyBounds.push(legacyWhere); else legacyAllowed = false
    where.push({ OR: [{ externalId: { in: values } }, ...(context === "GAME" && legacyWhere ? [{ AND: [outsideWhere, legacyWhere] }] : [])] })
    sql.push(Prisma.sql`(${ids(values)}${context === "GAME" && legacySql ? Prisma.sql` OR (${outside} AND ${legacySql})` : Prisma.empty})`)
  }
  if (context === "REAL") { where.push({ externalId: { in: overrides } }); sql.push(ids(overrides)) }
  if (params.search) {
    const pattern = `%${params.search}%`, escaped = params.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replaceAll("%", ".*").replaceAll("_", ".")
    const match = new RegExp(escaped, "iu")
    const values = matching(m => match.test(`${m.club?.name ?? ""} ${m.parentClub?.name ?? ""}`))
    const aliases = nationalitySearchAliases(params.search)
    nameSearch = [{ name: { contains: params.search, mode: "insensitive" } }, { nationality: { contains: params.search, mode: "insensitive" } },
      ...(aliases.length ? [{ nationality: { in: aliases, mode: "insensitive" as const } }] : [])]
    clubSearch = new Set(values)
    legacySearch = { OR: [...nameSearch, { club: { is: { name: { contains: params.search, mode: "insensitive" } } } }] }
    where.push({ OR: [...nameSearch, { externalId: { in: values } },
      ...(context === "GAME" ? [{ AND: [outsideWhere, { club: { is: { name: { contains: params.search, mode: "insensitive" as const } } } }] }] : [])] })
    sql.push(Prisma.sql`(p.name ILIKE ${pattern} OR p.nationality ILIKE ${pattern}${aliases.length ? Prisma.sql` OR p.nationality IN (${Prisma.join(aliases)})` : Prisma.empty}
      OR ${ids(values)}${context === "GAME" ? Prisma.sql` OR (${outside} AND c.name ILIKE ${pattern})` : Prisma.empty})`)
  }
  if (params.league) bound(matching(m => m.club?.league?.slug === params.league), { club: { is: { league: { is: { slug: params.league } } } } }, Prisma.sql`l.slug=${params.league}`)
  const current = params.currentClub ?? scope?.clubId
  if (current) bound(matching(m => m.club?.id === current), { clubId: current }, Prisma.sql`p."clubId"=${current}`)
  if (scope?.clubId && params.currentClub && params.currentClub !== scope.clubId) { where.push({ id: { in: [] } }); sql.push(Prisma.sql`FALSE`) }
  if (params.parentClub) bound(matching(m => m.parentClub?.id === params.parentClub))
  if (params.clubState === "LOAN") bound(selected.filter(row => activeLoans.has(row.eaId)).map(row => row.eaId))
  else if (params.clubState) bound(matching(m => m.state === params.clubState))
  if (params.nationalTeam) bound(matching(m => m.context === "GAME" && m.nationalTeams.some(t => t.eaTeamId === params.nationalTeam)))
  // Factor the disjoint selected/legacy branches once. Repeating NOT IN(overrides)
  // for search, club and league can exceed Prisma's parameter budget at catalogue scale.
  const exclusions = where.slice(0, excluded.length ? 1 : 0)
  if (context === "REAL" || membershipBounds.length) {
    let allowed = overrides.filter(id => !excluded.includes(id))
    for (const values of membershipBounds) { const set = new Set(values); allowed = allowed.filter(id => set.has(id)) }
    if (scope?.clubId && params.currentClub && params.currentClub !== scope.clubId) allowed = []
    const selectedBranches: Prisma.PlayerWhereInput[] = nameSearch && clubSearch ? [
      { externalId: { in: allowed.filter(id => clubSearch.has(id)) } },
      { AND: [{ externalId: { in: allowed.filter(id => !clubSearch.has(id)) } }, { OR: nameSearch }] },
    ] : [{ externalId: { in: allowed } }]
    const branches: Prisma.PlayerWhereInput[] = [{ OR: selectedBranches }]
    if (context === "GAME" && legacyAllowed && !(scope?.clubId && params.currentClub && params.currentClub !== scope.clubId))
      branches.push({ AND: [outsideWhere, ...legacyBounds, ...(legacySearch ? [legacySearch] : [])] })
    where.splice(0, where.length, ...exclusions, { OR: branches })
  } else if (nameSearch && clubSearch && legacySearch) {
    // Partition the override IDs: each is bound once even for a broad club search.
    const nonmatching = overrides.filter(id => !clubSearch.has(id))
    where.splice(0, where.length, ...exclusions, { OR: [...nameSearch, { AND: [
      { OR: [{ externalId: null }, { externalId: { notIn: nonmatching } }] },
      { OR: [{ externalId: { in: [...clubSearch] } }, { club: { is: { name: { contains: params.search, mode: "insensitive" } } } }] },
    ] }] })
  }
  const selectedSql = sql.length ? Prisma.join(sql, " AND ") : Prisma.sql`TRUE`
  if (context === "REAL" && scope?.publicSearch && (!params.clubState || params.clubState === "CLUB") && !params.parentClub && !params.nationalTeam) {
    // An approved current club is independent Real evidence. A joint
    // membership (including a free agent or loan) always takes precedence.
    const club: Prisma.ClubWhereInput = {
      eaImportVisibility: "PUBLIC",
      ...(current ? { id: current } : {}),
      ...(params.league ? { league: { is: { slug: params.league } } } : {}),
    }
    const approved: Prisma.PlayerWhereInput = { approvedCurrentClub: { is: { approvedClub: { is: club } } } }
    const term = Prisma.sql`${'%' + (params.search ?? '') + '%'}`
    const aliases = nationalitySearchAliases(params.search ?? "")
    // Resolve approved membership once. An EXISTS correlated on p inside the
    // override OR can run its club and league joins for every candidate.
    const approvedSql = Prisma.sql`p.id IN (SELECT approval."playerId" FROM "PlayerApprovedCurrentClub" approval
      JOIN "Club" ac ON ac.id=approval."approvedClubId" LEFT JOIN "League" al ON al.id=ac."leagueId"
      ${params.search ? Prisma.sql`JOIN "Player" approved_player ON approved_player.id=approval."playerId"` : Prisma.empty}
      WHERE ac."eaImportVisibility"='PUBLIC'
        ${current ? Prisma.sql`AND ac.id=${current}` : Prisma.empty}
        ${params.league ? Prisma.sql`AND al.slug=${params.league}` : Prisma.empty}
        ${params.search ? Prisma.sql`AND (approved_player.name ILIKE ${term} OR approved_player.nationality ILIKE ${term}
          OR approved_player.nationality=ANY(${aliases}::text[]) OR ac.name ILIKE ${term})` : Prisma.empty})`
    const searchWhere = params.search ? { OR: [...(nameSearch ?? []),
      { approvedCurrentClub: { is: { approvedClub: { is: { name: { contains: params.search, mode: "insensitive" as const } } } } } }] } : null
    return {
      where: [{ OR: [{ AND: where }, { AND: [outsideWhere, approved, ...(searchWhere ? [searchWhere] : [])] }] }],
      sql: Prisma.sql`((${selectedSql}) OR (${outside} AND ${approvedSql}))`,
    }
  }
  return { where, sql: selectedSql }
}
