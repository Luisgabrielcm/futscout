import { Prisma } from "../../app/generated/prisma/client"
import type { GetPlayersParams } from "../playerCatalogParams"
import { marketValueSql } from "../economicData/catalog"
import { nativePotentialIds, nativePotentialJson } from "../nativeFc27Profile.server"
import { selectedEaCatalog, verifiedEaCatalogueHash } from '../selectedEaCatalog.server'
import { nationalityFilterAliases } from '../nationalitySearch'
import { gameNationalityLabel } from '../nationalityMembership'
import {searchNameSql,searchRankSql} from '../searchSql'
import { selectedGameStylePlayers } from '../../services/selectedGameStyles'
import { gameMarketReferenceEur } from '../realEconomicGameFallback'
import { catalogueDigest, indexedCatalogueReadsEnabled, indexedReferenceRows } from '../indexedCatalogueRead'

export { readCatalogueQuery } from "../prismaReadOnly"

// Same baseline-first semantics as the profile reader; no model E estimate.
export const careerCeilingSql = Prisma.sql`COALESCE(nativep.potential,p.potential)`

export function potentialWhere(min?: number, max?: number): Prisma.PlayerWhereInput {
  if (min === undefined && max === undefined) return {}
  const range = { ...(min === undefined ? {} : { gte: min }), ...(max === undefined ? {} : { lte: max }) }
  // NULL IDs are outside the native population too; Prisma notIn excludes NULL.
  return { OR: [
    { externalId: { in: nativePotentialIds(min, max) } },
    { AND: [
      { OR: [{ externalId: null }, { externalId: { notIn: nativePotentialIds() } }] },
      { potential: range },
    ] },
  ] }
}

// SQL pagination handles derived potential and the to-many economic current relation.
// All candidates/filtering/pagination stay in PostgreSQL; only page IDs leave it.
type Catalogue = NonNullable<ReturnType<typeof selectedEaCatalog>>
type CataloguePlayer = Catalogue["players"][string]

type NationalityLabelGroup = { from: string; to: string; eaIds: string[] }
const nationalityLabelGroups = new WeakMap<Catalogue, NationalityLabelGroup[]>()
function selectedNationalityLabels(selection: Catalogue) {
  const hit = nationalityLabelGroups.get(selection)
  if (hit) return hit
  const groups = new Map<string, NationalityLabelGroup>()
  for (const [eaId, row] of Object.entries(selection.players)) {
    const from = row.gameNationality, to = gameNationalityLabel(from, row.gameNationalityEaId, selection.edition)
    if (!from || !to || from === to) continue
    const key = JSON.stringify([from, to]), group = groups.get(key) ?? { from, to, eaIds: [] }
    group.eaIds.push(eaId)
    groups.set(key, group)
  }
  const result = [...groups.values()]
  nationalityLabelGroups.set(selection, result)
  return result
}
type Projection = "catalog" | "listing" | "clubs"
let scalarCache: { selection: Catalogue; catalog?: string; listing?: string; clubs?: string; ids?: Map<string, [string, CataloguePlayer]> } | undefined

function clubScalar([eaId, row]: [string, CataloguePlayer]) {
  return {
    e: eaId, i: row.playerId, b: row.birthDate, a: row.available, o: row.overall,
    p: row.position, c: row.club?.eaId, f: row.gameFreeAgent ?? false,
  }
}
function listingScalar(entry: [string, CataloguePlayer]) {
  const [, row] = entry
  return {
    ...clubScalar(entry), u: row.potential, s: row.positions, n: row.gameName,
    g: row.gameNationality, d: row.gameBirthDate,
  }
}
function catalogueScalar(entry: [string, CataloguePlayer]) {
  const [, row] = entry
  return {
    ...listingScalar(entry), t: row.playStyles, h: row.gameAttributesAuthoritative ?? false,
    m: row.gameLoan === undefined ? undefined : row.gameLoan !== null, r: gameMarketReferenceEur(row),
    j: row.gameTraitFlags !== undefined, k: row.gameNationalTeams?.map(team => team.eaTeamId),
    v: row.attributes.pace, w: row.attributes.shooting, x: row.attributes.passing,
    y: row.attributes.dribbling, z: row.attributes.defending, q: row.attributes.physical,
  }
}
function selectionScalars(selection: Catalogue, projection: Projection, playerIds?: readonly string[]) {
  if (scalarCache?.selection !== selection) scalarCache = { selection }
  const encode = projection === "clubs" ? clubScalar : projection === "listing" ? listingScalar : catalogueScalar
  if (playerIds && playerIds.length <= (projection === "clubs" ? 2_048 : 256)) {
    const ids = scalarCache.ids ??= new Map(Object.entries(selection.players).map(entry => [entry[1].playerId, entry]))
    return JSON.stringify([...new Set(playerIds)].flatMap(id => {
      const entry = ids.get(id)
      return entry ? [encode(entry)] : []
    }))
  }
  return scalarCache[projection] ??= JSON.stringify(Object.entries(selection.players).map(encode))
}

export function fullCatalogueScalars(selection: Catalogue) {
  return JSON.stringify(Object.entries(selection.players).map(catalogueScalar))
}

let nativePotentialDigest: string | undefined
function nativePotentialRows() {
  if (indexedCatalogueReadsEnabled()) {
    nativePotentialDigest ??= catalogueDigest(nativePotentialJson())
    return Prisma.sql`(${indexedReferenceRows("potential-v1", nativePotentialDigest)}) AS nativep`
  }
  return Prisma.sql`json_to_recordset(${nativePotentialJson()}::json) AS nativep("eaId" text,potential int)`
}

const selectedIdentityJoin = Prisma.sql`sel."eaId"=p."externalId" AND sel."playerId"=p.id AND sel.birth=p."dateOfBirth"::date`

function selectedCatalogueRelation(selection: Catalogue, projection: Projection, playerIds?: readonly string[]) {
  const base = Prisma.sql`e text,i text,b date,a boolean,o int,p text,c text,f boolean`
  const sharedFields = Prisma.sql`"eaId","playerId",birth,available,overall,position,club,"freeAgent"`
  const record = projection === "clubs" ? base : Prisma.sql`${base},
    u int,s text[],t text,n text,g text,d date,h boolean,m boolean,r double precision,j boolean,k text[],
    v int,w int,x int,y int,z int,q int`
  const fields = projection === "clubs" ? sharedFields : Prisma.sql`${sharedFields},
    potential,positions,styles,"gameName","gameNationality","gameBirth","nativeAttributes","loan","gameMarketEur","nativeStyles","nationalTeams",
    pace,shooting,passing,dribbling,defending,physical`
  if (indexedCatalogueReadsEnabled()) {
    const digest = verifiedEaCatalogueHash(selection)
    const members = playerIds ? Prisma.sql`AND i=ANY(${[...playerIds]}::text[])` : Prisma.empty
    const columns = projection === "clubs" ? Prisma.sql`e,i,b,a,o,p,c,f` : Prisma.sql`e,i,b,a,o,p,c,f,u,s,t,n,g,d,h,m,r,j,k,v,w,x,y,z,q`
    return { rows: Prisma.sql`SELECT ${columns} FROM futscout_read.player
      WHERE digest=(SELECT futscout_read.require_generation('player-v1',${digest})) ${members}`, fields }
  }
  const scalars = selectionScalars(selection, projection, playerIds)
  return { rows: Prisma.sql`SELECT * FROM json_to_recordset(${scalars}::json) AS data(${record})`, fields }
}

export function selectedCatalogueJoin(selection: Catalogue, projection: Projection = "catalog", playerIds?: readonly string[]) {
  const { rows, fields } = selectedCatalogueRelation(selection, projection, playerIds)
  return Prisma.sql`LEFT JOIN (${rows}) AS sel(${fields}) ON ${selectedIdentityJoin}`
}
export const selectedCatalogueClubId = Prisma.sql`CASE WHEN sel."freeAgent" THEN NULL WHEN sel.club IS NOT NULL THEN sc.id ELSE p."clubId" END`
const selectedOverall = Prisma.sql`COALESCE(sel.overall,p."officialOverall")`
const selectedName = Prisma.sql`COALESCE(sel."gameName",p.name)`
const selectedCeiling = Prisma.sql`COALESCE(sel.potential,${careerCeilingSql})`
const selectedMarketValue = (market: Prisma.Sql) => Prisma.sql`CASE WHEN sel."freeAgent" THEN 0 ELSE ${market} END`

export function potentialPageSql(params: GetPlayersParams, scope?: { clubId?: string; searchClubIds?:string[];searchLeagueSlugs?:string[]; nationalities?: string[]; playerIds?: string[]; verifiedClubRoster?: boolean; featured?: 'form' | 'bargain'; excludeIds?: readonly string[]; publicSearch?: boolean; realFreeAgentIds?: readonly string[] }, birthDate?: Date, jointFilter?: Prisma.Sql, fcIqFilter?: Prisma.Sql, countOnly: boolean | "pageWithTotal" | "nationalities" = false) {
  const valueOrder = params.sort?.startsWith("value-")
  const selection = params.membershipContext !== 'REAL' && params.economicContext !== 'REAL' ? selectedEaCatalog() : null
  // Numeric EA metrics share a roster; only `selection` projects Game identity.
  const joinedSelection = selection ?? selectedEaCatalog()
  const nativeStyleSelection = selection ?? (scope?.publicSearch && params.playStyle ? joinedSelection : null)
  // Keep the row shape in SQL while only transmitting native fields the query
  // can observe. The published player DTO is still hydrated from the same sources.
  const nativeAttributesUsed = [params.minPace, params.minShooting, params.minPassing, params.minDribbling,
    params.minDefending, params.minPhysical].some(value => value !== undefined)
    || params.sort === 'pace-desc' || params.sort === 'passing-desc' || params.sort === 'dribbling-desc'
  const fullProjection = nativeAttributesUsed || params.playStyle || params.nationalTeam || params.clubState === 'LOAN'
    || scope?.publicSearch && valueOrder
  const currentMarket = scope?.publicSearch && valueOrder && joinedSelection ? Prisma.sql`COALESCE(${marketValueSql},
    CASE WHEN NOT EXISTS (SELECT 1 FROM "PlayerEconomicCurrent" current_market WHERE current_market."playerId"=p.id
      AND current_market.field='MARKET_VALUE') THEN sel."gameMarketEur" END)` : marketValueSql
  const market = selection ? selectedMarketValue(currentMarket)
    : scope?.realFreeAgentIds?.length ? Prisma.sql`CASE WHEN p."externalId"=ANY(${scope.realFreeAgentIds}::text[]) THEN 0 ELSE ${currentMarket} END` : currentMarket
  const personalFilters = params.preferredFoot || [params.minHeight, params.maxHeight, params.minSkillMoves, params.minWeakFoot].some(v => v !== undefined)
  const personalJoin = selection && personalFilters ? Prisma.sql`LEFT JOIN json_to_recordset(${JSON.stringify(Object.entries(selection.players).map(([eaId, row]) => ({
    eaId, id: row.playerId, birth: row.birthDate, height: row.height,
    skills: row.gameAttributesAuthoritative ? row.skillMoves ?? null : row.skillMoves,
    authoritative: row.gameAttributesAuthoritative ?? false, weak: row.weakFoot, foot: row.foot,
  })))}::json) AS personal("eaId" text,id text,birth date,height int,skills int,authoritative boolean,weak int,foot int)
    ON personal."eaId"=p."externalId" AND personal.id=p.id AND personal.birth=p."dateOfBirth"::date` : Prisma.empty
  const conditions = [selection ? Prisma.sql`(a.id IS NOT NULL OR ga.id IS NOT NULL OR sel."eaId" IS NOT NULL)` : scope?.verifiedClubRoster || scope?.publicSearch ? Prisma.sql`TRUE` : Prisma.sql`a.id IS NOT NULL`, Prisma.sql`p."eaImportVisibility"='PUBLIC'`]
  const overall = joinedSelection ? selectedOverall : Prisma.sql`p."officialOverall"`
  const position = selection ? Prisma.sql`COALESCE(sel.position,p.position)` : Prisma.sql`p.position`
  const name = selection ? selectedName : Prisma.sql`p.name`
  const nativeNationality = selection ? Prisma.sql`COALESCE(sel."gameNationality",p.nationality)` : Prisma.sql`p.nationality`
  const labels = selection ? selectedNationalityLabels(selection) : []
  // Same authenticated country identities as cards/profiles, before filtering,
  // counting or paging. Keep the immutable indexed/raw source rows unchanged.
  const nationality = labels.length ? Prisma.sql`CASE ${Prisma.join(labels.map(group => Prisma.sql`
    WHEN sel."eaId"=ANY(${group.eaIds}::text[]) AND sel."gameNationality"=${group.from} THEN ${group.to}`), ' ')}
    ELSE ${nativeNationality} END` : nativeNationality
  const dob = selection ? Prisma.sql`COALESCE(sel."gameBirth",p."dateOfBirth")` : Prisma.sql`p."dateOfBirth"`
  const attribute = (column: string) => {
    const field = Prisma.raw(`"${column}"`)
    return selection ? Prisma.sql`CASE WHEN sel.position='GOL' THEN NULL WHEN sel."nativeAttributes" THEN sel.${field} ELSE COALESCE(sel.${field},a.${field}) END`
      : Prisma.sql`a.${field}`
  }
  const ceiling = joinedSelection ? selectedCeiling : careerCeilingSql
  if (selection) conditions.push(params.clubState === 'NOT_IN_SQUAD'
    ? Prisma.sql`(sel.available=false OR (sel."eaId" IS NULL AND ${jointFilter ?? Prisma.sql`FALSE`}))`
    : Prisma.sql`sel.available IS DISTINCT FROM false`)
  if (scope?.clubId && (!jointFilter || selection)) conditions.push(Prisma.sql`c.id=${scope.clubId}`)
  if (scope?.playerIds) conditions.push(Prisma.sql`p.id = ANY(${scope.playerIds}::text[])`)
  if(scope?.searchClubIds&&(!jointFilter||selection))conditions.push(Prisma.sql`c.id=ANY(${scope.searchClubIds}::text[])`)
  if(scope?.searchLeagueSlugs&&(!jointFilter||selection))conditions.push(Prisma.sql`l.slug=ANY(${scope.searchLeagueSlugs}::text[])`)
  if (scope?.nationalities) conditions.push(scope.nationalities.length
    ? Prisma.sql`${nationality}=ANY(${[...new Set(scope.nationalities.flatMap(value => [value, ...nationalityFilterAliases(value)]))]}::text[])` : Prisma.sql`FALSE`)
  if (params.search) {
    conditions.push(Prisma.sql`(${searchNameSql(name,params.search)} OR ${searchNameSql(Prisma.sql`p.name`,params.search)})`)
  }
  if (params.position) conditions.push(selection ? Prisma.sql`(${position}=${params.position} OR
    CASE WHEN sel.position IS NULL THEN (p."secondaryPosition"=${params.position} OR ${params.position}=ANY(p."secondaryPositions"))
    ELSE ${params.position}=ANY(sel.positions) END)` : Prisma.sql`(p.position=${params.position} OR p."secondaryPosition"=${params.position} OR ${params.position}=ANY(p."secondaryPositions"))`)
  if(params.positions){const wanted=params.positions.split(',');conditions.push(selection?Prisma.sql`(${position}=ANY(${wanted}::text[]) OR CASE WHEN sel.position IS NULL THEN (p."secondaryPosition"=ANY(${wanted}::text[]) OR p."secondaryPositions" && ${wanted}::text[]) ELSE sel.positions && ${wanted}::text[] END)`:Prisma.sql`(p.position=ANY(${wanted}::text[]) OR p."secondaryPosition"=ANY(${wanted}::text[]) OR p."secondaryPositions" && ${wanted}::text[])`)}
  if (params.league && (!jointFilter || selection)) conditions.push(Prisma.sql`l.slug=${params.league}`)
  if (selection && params.clubState === 'FREE_AGENT') conditions.push(Prisma.sql`CASE
    WHEN sel."freeAgent" THEN TRUE WHEN sel.club IS NOT NULL THEN FALSE ELSE ${jointFilter ?? Prisma.sql`FALSE`} END`)
  else if (selection && params.clubState === 'LOAN') conditions.push(Prisma.sql`c.id IS NOT NULL AND COALESCE(sel.loan, ${jointFilter ?? Prisma.sql`FALSE`})`)
  else if (jointFilter && (!selection || params.parentClub || params.clubState && !['CLUB', 'NOT_IN_SQUAD'].includes(params.clubState))) conditions.push(jointFilter)
  if (selection && params.nationalTeam) conditions.push(Prisma.sql`CASE WHEN sel."nationalTeams" IS NOT NULL
    THEN ${params.nationalTeam}=ANY(sel."nationalTeams") ELSE ${jointFilter ?? Prisma.sql`FALSE`} END`)
  if (selection && params.currentClub) conditions.push(Prisma.sql`c.id=${params.currentClub}`)
  if (selection && params.clubState === 'CLUB') conditions.push(Prisma.sql`c.id IS NOT NULL`)
  if (fcIqFilter) conditions.push(fcIqFilter)
  if (scope?.featured === 'form') conditions.push(Prisma.sql`p.form IN ('Péssima','Ruim')`)
  if (scope?.featured === 'bargain') conditions.push(Prisma.sql`${market}>0`)
  if (scope?.excludeIds?.length) conditions.push(Prisma.sql`NOT (p.id = ANY(${[...scope.excludeIds]}::text[]))`)
  if (params.nationality) conditions.push(Prisma.sql`${nationality}=ANY(${[params.nationality, ...nationalityFilterAliases(params.nationality)]}::text[])`)
  const height = selection && personalFilters ? Prisma.sql`COALESCE(personal.height,p.height)` : Prisma.sql`p.height`
  const skills = selection && personalFilters ? Prisma.sql`CASE WHEN personal.authoritative THEN personal.skills ELSE COALESCE(personal.skills,p."skillMoves") END` : Prisma.sql`p."skillMoves"`
  const weak = selection && personalFilters ? Prisma.sql`COALESCE(personal.weak,p."weakFootAbility")` : Prisma.sql`p."weakFootAbility"`
  const foot = selection && personalFilters ? Prisma.sql`CASE personal.foot WHEN 1 THEN 'Direito' WHEN 2 THEN 'Esquerdo' ELSE p."preferredFoot" END` : Prisma.sql`p."preferredFoot"`
  if (params.preferredFoot) conditions.push(Prisma.sql`${foot}=${params.preferredFoot}`)
  if (params.minHeight !== undefined) conditions.push(Prisma.sql`${height}>=${params.minHeight}`)
  if (params.maxHeight !== undefined) conditions.push(Prisma.sql`${height}<=${params.maxHeight}`)
  if (params.minSkillMoves !== undefined) conditions.push(Prisma.sql`${skills}>=${params.minSkillMoves}`)
  if (params.minWeakFoot !== undefined) conditions.push(Prisma.sql`${weak}>=${params.minWeakFoot}`)
  if (birthDate) conditions.push(Prisma.sql`${dob}>=${birthDate}`)
  if (params.minAge !== undefined) {
    const now = new Date()
    const end = new Date(Date.UTC(now.getUTCFullYear() - params.minAge, now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999))
    conditions.push(Prisma.sql`${dob}<=${end}`)
  }
  if (params.maxOverall !== undefined) conditions.push(Prisma.sql`${overall}<=${params.maxOverall}`)
  if (params.minOverall !== undefined) conditions.push(Prisma.sql`${overall}>=${params.minOverall}`)
  if (params.minValue !== undefined) conditions.push(Prisma.sql`${market}>=${params.minValue}`)
  if (params.maxValue !== undefined) conditions.push(Prisma.sql`${market}<=${params.maxValue}`)
  for (const [key, column] of [["minPace", "pace"], ["minShooting", "shooting"], ["minPassing", "passing"], ["minDribbling", "dribbling"], ["minDefending", "defending"], ["minPhysical", "physical"]] as const) {
    if (params[key] !== undefined) conditions.push(Prisma.sql`${attribute(column)}>=${params[key]}`)
  }
  if (params.playStyle) {
    const legacyMatch = Prisma.sql`EXISTS (SELECT 1 FROM "PlayerPlayStyle" ps JOIN "PlayStyle" s ON s.id=ps."playStyleId"
      WHERE ps."playerId"=p.id AND s.code=${params.playStyle}${params.playStyleLevel ? Prisma.sql` AND ps.level=${params.playStyleLevel}` : Prisma.empty})`
    if (nativeStyleSelection) {
      const nativeMatches = selectedGameStylePlayers(nativeStyleSelection, params.playStyle, params.playStyleLevel)
      conditions.push(Prisma.sql`CASE WHEN sel."nativeStyles" THEN p.id=ANY(${nativeMatches}::text[])
        ELSE (sel.styles IS NULL OR sel.styles='UNCHANGED') AND ${legacyMatch} END`)
    } else conditions.push(legacyMatch)
  }
  const bounds = []
  // The paginated surface hydrates the score from the player DTO. Only
  // ordering or bounds require joining native potential before pagination.
  const needsCeiling = (countOnly !== "pageWithTotal" && !valueOrder) || params.sort?.startsWith('potential-') ||
    params.minPotential !== undefined || params.maxPotential !== undefined
  const score = valueOrder ? market : needsCeiling ? ceiling : Prisma.sql`NULL::integer`
  const order = (() => {
    if(params.sort==='relevance')return Prisma.sql`"searchRank" DESC`
    if (scope?.featured === 'bargain') return Prisma.sql`"officialOverall" DESC, score ASC`
    if (params.sort === 'overall-asc') return Prisma.sql`"officialOverall" ASC`
    if (params.sort === 'name-asc') return Prisma.sql`name ASC`
    if (params.sort === 'name-desc') return Prisma.sql`name DESC`
    if (params.sort === 'position-asc') return Prisma.sql`position ASC`
    if (params.sort === 'position-desc') return Prisma.sql`position DESC`
    if (params.sort === 'nationality-asc') return Prisma.sql`nationality ASC NULLS LAST`
    if (params.sort === 'nationality-desc') return Prisma.sql`nationality DESC NULLS LAST`
    if (params.sort === 'club-asc') return Prisma.sql`club ASC NULLS LAST`
    if (params.sort === 'club-desc') return Prisma.sql`club DESC NULLS LAST`
    if (params.sort === 'league-asc') return Prisma.sql`league ASC NULLS LAST`
    if (params.sort === 'league-desc') return Prisma.sql`league DESC NULLS LAST`
    if (params.sort === 'age-asc') return Prisma.sql`"dateOfBirth" DESC NULLS LAST`
    if (params.sort === 'age-desc') return Prisma.sql`"dateOfBirth" ASC NULLS LAST`
    if (params.sort === 'pace-desc') return Prisma.sql`pace DESC NULLS LAST`
    if (params.sort === 'passing-desc') return Prisma.sql`passing DESC NULLS LAST`
    if (params.sort === 'dribbling-desc') return Prisma.sql`dribbling DESC NULLS LAST`
    if (params.sort?.startsWith('potential-') || valueOrder) return Prisma.sql`score ${params.sort === 'potential-asc' || params.sort === 'value-asc' ? Prisma.sql`ASC` : Prisma.sql`DESC`} NULLS LAST`
    return Prisma.sql`"officialOverall" DESC`
  })()
  const potentialColumn = Prisma.raw(valueOrder ? '"potentialScore"' : 'score')
  if (params.minPotential !== undefined) bounds.push(Prisma.sql`${potentialColumn}>=${params.minPotential}`)
  if (params.maxPotential !== undefined) bounds.push(Prisma.sql`${potentialColumn}<=${params.maxPotential}`)
  const candidates = Prisma.sql`WITH candidates AS (
    SELECT p.id,${name} AS name,${overall} AS "officialOverall",${dob} AS "dateOfBirth",${position} AS position,
    ${nationality} AS nationality,c.name AS club,l.name AS league,${score} AS score,
    ${params.search&&params.sort==='relevance'?Prisma.sql`GREATEST(${searchRankSql(name,params.search)},${searchRankSql(Prisma.sql`p.name`,params.search)})`:Prisma.sql`0`} AS "searchRank",
    ${attribute('pace')} AS pace,${attribute('passing')} AS passing,${attribute('dribbling')} AS dribbling
    ${valueOrder && needsCeiling ? Prisma.sql`,${ceiling} AS "potentialScore"` : Prisma.empty}
    FROM "Player" p
    ${personalJoin}
    ${joinedSelection ? selectedCatalogueJoin(joinedSelection, fullProjection ? "catalog" : "listing", scope?.playerIds) : Prisma.empty}
    ${selection ? Prisma.sql`LEFT JOIN "PlayerGoalkeeperAttributes" ga ON ga."playerId"=p.id` : Prisma.empty}
    ${selection ? Prisma.sql`LEFT JOIN "Club" sc ON sc."externalId"=sel.club AND sc."eaImportVisibility"='PUBLIC'` : Prisma.empty}
    LEFT JOIN "Club" c ON c.id=${selection ? selectedCatalogueClubId : Prisma.sql`p."clubId"`}
    LEFT JOIN "League" l ON l.id=c."leagueId"
    ${selection || scope?.verifiedClubRoster || scope?.publicSearch ? Prisma.sql`LEFT JOIN` : Prisma.sql`JOIN`} "PlayerAttributes" a ON a."playerId"=p.id
    ${needsCeiling ? Prisma.sql`LEFT JOIN ${nativePotentialRows()} ON nativep."eaId"=p."externalId"` : Prisma.empty}
    WHERE ${Prisma.join(conditions, " AND ")})`
  const range = bounds.length ? Prisma.sql`WHERE ${Prisma.join(bounds, " AND ")}` : Prisma.empty
  const stableOrder = Prisma.sql`${order}, "officialOverall" DESC,name ASC,id ASC`
  // Server-only scalar inventory, with exactly the public catalogue eligibility.
  // No squad relation, page limit or player profile/assets are transferred.
  if (countOnly === "nationalities") return Prisma.sql`${candidates}
    SELECT DISTINCT candidates.id,candidates.nationality,p."externalId",p."dateOfBirth"
    FROM candidates JOIN "Player" p ON p.id=candidates.id ${range} ORDER BY candidates.id`
  const window = Prisma.sql`LIMIT ${params.pageSize ?? 24} OFFSET ${((params.page ?? 1) - 1) * (params.pageSize ?? 24)}`
  if (countOnly === "pageWithTotal") return Prisma.sql`${candidates}, matched AS MATERIALIZED (SELECT * FROM candidates ${range}),
    page AS (SELECT * FROM matched ORDER BY ${stableOrder} ${window})
    SELECT page.id,page.score,totals.total FROM (SELECT count(*)::int AS total FROM matched) totals
    LEFT JOIN page ON true ORDER BY ${stableOrder}`
  return Prisma.sql`${candidates}
    SELECT ${countOnly ? Prisma.sql`count(*)::int AS total` : Prisma.sql`id,score`} FROM candidates ${range}
    ${countOnly ? Prisma.empty : Prisma.sql`ORDER BY ${stableOrder} ${window}`}`
}

export function featuredPlayerIdsSql() {
  const selection = selectedEaCatalog()
  const rank = (params: GetPlayersParams, featured?: "form" | "bargain") =>
    Prisma.sql`ARRAY(SELECT id FROM (${potentialPageSql(params, featured ? { featured } : undefined)}) AS ranked)`
  if (!selection) {
    const buckets = [
      rank({ sort: "overall-desc", pageSize: 8 }),
      rank({ minOverall: 84, sort: "overall-desc", pageSize: 4 }, "form"),
      rank({ minOverall: 80, maxValue: 50_000_000, sort: "value-asc", pageSize: 4 }, "bargain"),
      rank({ minPotential: 87, sort: "potential-desc", pageSize: 4 }),
    ]
    return Prisma.sql`SELECT (${Prisma.join(buckets, " || ")}) AS ids`
  }
  // Each bucket reads the same roster and current market/form from one DB
  // snapshot. The four orderings and their tie breakers remain independent.
  return Prisma.sql`
    WITH featured AS MATERIALIZED (
      SELECT p.id, ${selectedName} AS name, ${selectedOverall} AS overall, p.form,
        ${selectedCeiling} AS potential,
        CASE WHEN ${selectedOverall}>=80 THEN ${selectedMarketValue(marketValueSql)} END AS value
      FROM "Player" p
      ${selectedCatalogueJoin(selection, "listing")}
      LEFT JOIN "PlayerAttributes" a ON a."playerId"=p.id
      LEFT JOIN "PlayerGoalkeeperAttributes" ga ON ga."playerId"=p.id
      LEFT JOIN ${nativePotentialRows()}
        ON nativep."eaId"=p."externalId"
      WHERE p."eaImportVisibility"='PUBLIC' AND sel.available IS DISTINCT FROM false
        AND (a.id IS NOT NULL OR ga.id IS NOT NULL OR sel."eaId" IS NOT NULL)
    )
    SELECT ARRAY(SELECT id FROM featured ORDER BY overall DESC,name ASC,id ASC LIMIT 8)
      || ARRAY(SELECT id FROM featured WHERE overall>=84 AND form IN ('Péssima','Ruim') ORDER BY overall DESC,name ASC,id ASC LIMIT 4)
      || ARRAY(SELECT id FROM featured WHERE overall>=80 AND value>0 AND value<=50000000 ORDER BY overall DESC,value ASC,name ASC,id ASC LIMIT 4)
      || ARRAY(SELECT id FROM featured WHERE potential>=87 ORDER BY potential DESC,overall DESC,name ASC,id ASC LIMIT 4) AS ids`
}
