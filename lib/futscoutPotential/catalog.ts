import { Prisma } from "../../app/generated/prisma/client"
import type { GetPlayersParams } from "../playerCatalogParams"
import { marketValueSql } from "../economicData/catalog"
import { nativePotentialIds, nativePotentialJson } from "../nativeFc27Profile.server"
import { selectedEaCatalog } from '../selectedEaCatalog.server'
import { nationalitySearchAliases } from '../nationalitySearch'
import { selectedGameStyles } from '../../services/selectedGameStyles'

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
let scalarCache: { selection: ReturnType<typeof selectedEaCatalog>; json: string } | undefined

// Only idempotent catalogue reads can be repeated after a pooled connection closes.
export async function readCatalogueQuery<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read()
  } catch (error) {
    const failure = error as { code?: unknown; message?: unknown; meta?: { code?: unknown; driverAdapterError?: {
      cause?: { kind?: unknown; originalCode?: unknown; originalMessage?: unknown }
    } } } | null
    const cause = failure?.meta?.driverAdapterError?.cause
    const state = cause?.originalCode ?? failure?.meta?.code
    const poolerLostServer = (state === "08P01" || typeof failure?.message === "string" && failure.message.includes("08P01")) &&
      [cause?.originalMessage, failure?.message].some(message => typeof message === "string" && message.includes("server conn crashed?"))
    const closed = failure?.code === "P1017" || ((failure?.code === "P2010" || failure?.code === "P2039") && (
      cause?.kind === "ConnectionClosed" ||
      state === "08003" || state === "08006" || state === "57P01" || state === "ECONNRESET" || poolerLostServer
    ))
    if (!closed) throw error
    console.warn("FUTSCOUT_CATALOGUE_READ_CONNECTION_CLOSED_RETRY")
    await new Promise(resolve => setTimeout(resolve, 400 + Math.random() * 200))
    return read()
  }
}

function selectionScalars(selection: NonNullable<ReturnType<typeof selectedEaCatalog>>) {
  if (scalarCache?.selection === selection) return scalarCache.json
  const json = JSON.stringify(Object.entries(selection.players).map(([eaId, row]) => ({
    eaId, playerId: row.playerId, birth: row.birthDate, available: row.available, overall: row.overall, potential: row.potential,
    position: row.position, positions: row.positions, club: row.club?.eaId, freeAgent: row.gameFreeAgent ?? false, styles: row.playStyles,
    gameName: row.gameName, gameNationality: row.gameNationality, gameBirth: row.gameBirthDate, nativeAttributes: row.gameAttributesAuthoritative ?? false,
    nativeStyles: row.gameTraitFlags !== undefined, nationalTeams: row.gameNationalTeams?.map(team => team.eaTeamId),
    pace: row.attributes.pace, shooting: row.attributes.shooting, passing: row.attributes.passing,
    dribbling: row.attributes.dribbling, defending: row.attributes.defending, physical: row.attributes.physical
  })))
  scalarCache = { selection, json }
  return json
}

export function selectedCatalogueJoin(selection: NonNullable<ReturnType<typeof selectedEaCatalog>>) {
  return Prisma.sql`LEFT JOIN jsonb_to_recordset(${selectionScalars(selection)}::jsonb) AS sel("eaId" text,"playerId" text,birth date,available boolean,overall int,potential int,position text,positions text[],club text,"freeAgent" boolean,styles text,"gameName" text,"gameNationality" text,"gameBirth" date,"nativeAttributes" boolean,"nativeStyles" boolean,"nationalTeams" text[],pace int,shooting int,passing int,dribbling int,defending int,physical int)
    ON sel."eaId"=p."externalId" AND sel."playerId"=p.id AND sel.birth=p."dateOfBirth"::date`
}
export const selectedCatalogueClubId = Prisma.sql`CASE WHEN sel."freeAgent" THEN NULL WHEN sel.club IS NOT NULL THEN sc.id ELSE p."clubId" END`

export function potentialPageSql(params: GetPlayersParams, scope?: { clubId?: string; nationalities?: string[]; featured?: 'form' | 'bargain'; excludeIds?: readonly string[] }, birthDate?: Date, jointFilter?: Prisma.Sql, fcIqFilter?: Prisma.Sql, countOnly: boolean | "pageWithTotal" = false) {
  const selection = params.membershipContext !== 'REAL' && params.economicContext !== 'REAL' ? selectedEaCatalog() : null
  const market = selection ? Prisma.sql`CASE WHEN sel."freeAgent" THEN 0 ELSE ${marketValueSql} END` : marketValueSql
  const conditions = [selection ? Prisma.sql`(a.id IS NOT NULL OR ga.id IS NOT NULL OR sel."eaId" IS NOT NULL)` : Prisma.sql`a.id IS NOT NULL`, Prisma.sql`p."eaImportVisibility"='PUBLIC'`]
  const overall = selection ? Prisma.sql`COALESCE(sel.overall,p."officialOverall")` : Prisma.sql`p."officialOverall"`
  const position = selection ? Prisma.sql`COALESCE(sel.position,p.position)` : Prisma.sql`p.position`
  const name = selection ? Prisma.sql`COALESCE(sel."gameName",p.name)` : Prisma.sql`p.name`
  const nationality = selection ? Prisma.sql`COALESCE(sel."gameNationality",p.nationality)` : Prisma.sql`p.nationality`
  const dob = selection ? Prisma.sql`COALESCE(sel."gameBirth",p."dateOfBirth")` : Prisma.sql`p."dateOfBirth"`
  const attribute = (column: string) => {
    const field = Prisma.raw(`"${column}"`)
    return selection ? Prisma.sql`CASE WHEN sel.position='GOL' THEN NULL WHEN sel."nativeAttributes" THEN sel.${field} ELSE COALESCE(sel.${field},a.${field}) END`
      : Prisma.sql`a.${field}`
  }
  const ceiling = selection ? Prisma.sql`COALESCE(sel.potential,${careerCeilingSql})` : careerCeilingSql
  if (selection) conditions.push(params.clubState === 'NOT_IN_SQUAD'
    ? Prisma.sql`(sel.available=false OR (sel."eaId" IS NULL AND ${jointFilter ?? Prisma.sql`FALSE`}))`
    : Prisma.sql`sel.available IS DISTINCT FROM false`)
  if (scope?.clubId && (!jointFilter || selection)) conditions.push(Prisma.sql`c.id=${scope.clubId}`)
  if (scope?.nationalities) conditions.push(scope.nationalities.length
    ? Prisma.sql`${nationality}=ANY(${[...new Set(scope.nationalities.flatMap(value => [value, ...nationalitySearchAliases(value)]))]}::text[])` : Prisma.sql`FALSE`)
  if (params.search && (!jointFilter || selection)) {
    // Match the existing Prisma contains/ILIKE semantics, including %/_ patterns.
    const pattern = `%${params.search}%`
    const aliases = nationalitySearchAliases(params.search)
    conditions.push(Prisma.sql`(${name} ILIKE ${pattern} OR ${nationality} ILIKE ${pattern} OR c.name ILIKE ${pattern}
      OR ${nationality}=ANY(${aliases}::text[]))`)
  }
  if (params.position) conditions.push(selection ? Prisma.sql`(${position}=${params.position} OR
    CASE WHEN sel.position IS NULL THEN (p."secondaryPosition"=${params.position} OR ${params.position}=ANY(p."secondaryPositions"))
    ELSE ${params.position}=ANY(sel.positions) END)` : Prisma.sql`(p.position=${params.position} OR p."secondaryPosition"=${params.position} OR ${params.position}=ANY(p."secondaryPositions"))`)
  if (params.league && (!jointFilter || selection)) conditions.push(Prisma.sql`l.slug=${params.league}`)
  if (selection && params.clubState === 'FREE_AGENT') conditions.push(Prisma.sql`CASE
    WHEN sel."freeAgent" THEN TRUE WHEN sel.club IS NOT NULL THEN FALSE ELSE ${jointFilter ?? Prisma.sql`FALSE`} END`)
  else if (jointFilter && (!selection || params.parentClub || params.clubState && !['CLUB', 'NOT_IN_SQUAD'].includes(params.clubState))) conditions.push(jointFilter)
  if (selection && params.nationalTeam) conditions.push(Prisma.sql`CASE WHEN sel."nationalTeams" IS NOT NULL
    THEN ${params.nationalTeam}=ANY(sel."nationalTeams") ELSE ${jointFilter ?? Prisma.sql`FALSE`} END`)
  if (selection && params.currentClub) conditions.push(Prisma.sql`c.id=${params.currentClub}`)
  if (selection && params.clubState === 'CLUB') conditions.push(Prisma.sql`c.id IS NOT NULL`)
  if (fcIqFilter) conditions.push(fcIqFilter)
  if (scope?.featured === 'form') conditions.push(Prisma.sql`p.form IN ('Péssima','Ruim')`)
  if (scope?.featured === 'bargain') conditions.push(Prisma.sql`${market}>0`)
  if (scope?.excludeIds?.length) conditions.push(Prisma.sql`NOT (p.id = ANY(${[...scope.excludeIds]}::text[]))`)
  if (birthDate) conditions.push(Prisma.sql`${dob}>=${birthDate}`)
  if (params.minOverall !== undefined) conditions.push(Prisma.sql`${overall}>=${params.minOverall}`)
  if (params.minValue !== undefined) conditions.push(Prisma.sql`${market}>=${params.minValue}`)
  if (params.maxValue !== undefined) conditions.push(Prisma.sql`${market}<=${params.maxValue}`)
  for (const [key, column] of [["minPace", "pace"], ["minShooting", "shooting"], ["minPassing", "passing"], ["minDribbling", "dribbling"], ["minDefending", "defending"], ["minPhysical", "physical"]] as const) {
    if (params[key] !== undefined) conditions.push(Prisma.sql`${attribute(column)}>=${params[key]}`)
  }
  if (params.playStyle) {
    const legacyMatch = Prisma.sql`EXISTS (SELECT 1 FROM "PlayerPlayStyle" ps JOIN "PlayStyle" s ON s.id=ps."playStyleId"
      WHERE ps."playerId"=p.id AND s.code=${params.playStyle}${params.playStyleLevel ? Prisma.sql` AND ps.level=${params.playStyleLevel}` : Prisma.empty})`
    if (selection) {
      const nativeMatches = Object.values(selection.players).filter(row => selectedGameStyles(row)?.some(style =>
        style.id === params.playStyle && (!params.playStyleLevel || style.level === params.playStyleLevel))).map(row => row.playerId)
      conditions.push(Prisma.sql`CASE WHEN sel."nativeStyles" THEN p.id=ANY(${nativeMatches}::text[])
        ELSE (sel.styles IS NULL OR sel.styles='UNCHANGED') AND ${legacyMatch} END`)
    } else conditions.push(legacyMatch)
  }
  const bounds = []
  const valueOrder = params.sort?.startsWith("value-")
  const score = valueOrder ? market : ceiling
  const order = (() => {
    if (scope?.featured === 'bargain') return Prisma.sql`"officialOverall" DESC, score ASC`
    if (params.sort === 'overall-asc') return Prisma.sql`"officialOverall" ASC`
    if (params.sort === 'name-asc') return Prisma.sql`name ASC`
    if (params.sort === 'name-desc') return Prisma.sql`name DESC`
    if (params.sort === 'position-asc') return Prisma.sql`position ASC`
    if (params.sort === 'age-asc') return Prisma.sql`"dateOfBirth" DESC NULLS LAST`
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
    SELECT p.id,${name} AS name,${overall} AS "officialOverall",${dob} AS "dateOfBirth",${position} AS position,${score} AS score,
    ${attribute('pace')} AS pace,${attribute('passing')} AS passing,${attribute('dribbling')} AS dribbling
    ${valueOrder ? Prisma.sql`,${ceiling} AS "potentialScore"` : Prisma.empty}
    FROM "Player" p
    ${selection ? Prisma.sql`${selectedCatalogueJoin(selection)}
      LEFT JOIN "PlayerGoalkeeperAttributes" ga ON ga."playerId"=p.id` : Prisma.empty}
    ${selection ? Prisma.sql`LEFT JOIN "Club" sc ON sc."externalId"=sel.club AND sc."eaImportVisibility"='PUBLIC'` : Prisma.empty}
    LEFT JOIN "Club" c ON c.id=${selection ? selectedCatalogueClubId : Prisma.sql`p."clubId"`}
    LEFT JOIN "League" l ON l.id=c."leagueId"
    ${selection ? Prisma.sql`LEFT JOIN` : Prisma.sql`JOIN`} "PlayerAttributes" a ON a."playerId"=p.id
    LEFT JOIN jsonb_to_recordset(${nativePotentialJson()}::jsonb) AS nativep("eaId" text,potential int)
      ON nativep."eaId"=p."externalId"
    WHERE ${Prisma.join(conditions, " AND ")})`
  const range = bounds.length ? Prisma.sql`WHERE ${Prisma.join(bounds, " AND ")}` : Prisma.empty
  const stableOrder = Prisma.sql`${order}, "officialOverall" DESC,name ASC,id ASC`
  const window = Prisma.sql`LIMIT ${params.pageSize ?? 24} OFFSET ${((params.page ?? 1) - 1) * (params.pageSize ?? 24)}`
  if (countOnly === "pageWithTotal") return Prisma.sql`${candidates}, matched AS MATERIALIZED (SELECT * FROM candidates ${range}),
    page AS (SELECT * FROM matched ORDER BY ${stableOrder} ${window})
    SELECT page.id,page.score,totals.total FROM (SELECT count(*)::int AS total FROM matched) totals
    LEFT JOIN page ON true ORDER BY ${stableOrder}`
  return Prisma.sql`${candidates}
    SELECT ${countOnly ? Prisma.sql`count(*)::int AS total` : Prisma.sql`id,score`} FROM candidates ${range}
    ${countOnly ? Prisma.empty : Prisma.sql`ORDER BY ${stableOrder} ${window}`}`
}
