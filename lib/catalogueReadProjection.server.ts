import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { selectedCatalogueDigest, type SelectedEaCatalog } from "./selectedEaCatalog.server"
import { gameMarketReferenceEur } from "./realEconomicGameFallback"
type Catalogue = SelectedEaCatalog
type CataloguePlayer = Catalogue["players"][string]
export type Projection = "catalog" | "listing" | "market" | "clubs"
type ProjectionFile = Projection | "club-index"
const projectionTypes = ["catalog", "listing", "market", "clubs", "club-index"] as const
type ProjectionHashes = Record<ProjectionFile, string>
type ProjectionCache = {
  selection: Catalogue
  scalars: Partial<Record<Projection, string>>
  hashes?: ProjectionHashes | null
  ids?: Map<string, [string, CataloguePlayer]>
  clubs?: Map<string, string[]>
}
let scalarCache: ProjectionCache | undefined

function cacheFor(selection: Catalogue) {
  if (scalarCache?.selection !== selection) scalarCache = { selection, scalars: {} }
  return scalarCache
}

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
function marketScalar(entry: [string, CataloguePlayer]) {
  return { ...listingScalar(entry), r: gameMarketReferenceEur(entry[1]) }
}

function catalogueScalar(entry: [string, CataloguePlayer]) {
  const [, row] = entry
  return {
    ...marketScalar(entry), t: row.playStyles, h: row.gameAttributesAuthoritative ?? false,
    m: row.gameLoan === undefined ? undefined : row.gameLoan !== null,
    j: row.gameTraitFlags !== undefined, k: row.gameNationalTeams?.map(team => team.eaTeamId),
    v: row.attributes.pace, w: row.attributes.shooting, x: row.attributes.passing,
    y: row.attributes.dribbling, z: row.attributes.defending, q: row.attributes.physical,
  }
}
const encoders = { clubs: clubScalar, listing: listingScalar, market: marketScalar, catalog: catalogueScalar }
const checksum = (contents: Buffer | string) => createHash("sha256").update(contents).digest("hex")
const prefix = (digest: string) => `private/ea-catalog/read-v1-${digest}`

function clubIndex(selection: Catalogue) {
  const clubs = new Map<string, string[]>()
  for (const row of Object.values(selection.players)) {
    if (!row.available || row.gameFreeAgent || !row.club) continue
    const roster = clubs.get(row.club.eaId)
    if (roster) roster.push(row.playerId)
    else clubs.set(row.club.eaId, [row.playerId])
  }
  return clubs
}

function encodeProjection(selection: Catalogue, projection: ProjectionFile) {
  return JSON.stringify(projection === "club-index"
    ? [...clubIndex(selection)]
    : Object.entries(selection.players).map(encoders[projection]))
}

export function prepareCatalogueReadFiles(selection: Catalogue) {
  const digest = selectedCatalogueDigest(selection)
  if (!digest) throw Error("CATALOGUE_READ_PROJECTION_UNBOUND")
  const artifacts = projectionTypes.map(type => ({
    type, file: `${prefix(digest)}-${type}.json`, contents: encodeProjection(selection, type),
  }))
  const hashes = Object.fromEntries(artifacts.map(({ type, contents }) => [type, checksum(contents)]))
  return [...artifacts, { file: `${prefix(digest)}.json`, contents: JSON.stringify({ digest, hashes }) }]
}

function readPreparedProjection(selection: Catalogue, cache: ProjectionCache, type: ProjectionFile) {
  const digest = selectedCatalogueDigest(selection)
  if (!digest) return
  if (cache.hashes === undefined) {
    let text: string
    try {
      text = readFileSync(`${prefix(digest)}.json`, "utf8")
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
      cache.hashes = null
      return
    }
    const manifest = JSON.parse(text) as { digest?: string; hashes?: ProjectionHashes }
    if (manifest.digest !== digest || !manifest.hashes ||
        !projectionTypes.every(name => /^[a-f0-9]{64}$/.test(manifest.hashes![name]))) {
      throw Error("CATALOGUE_READ_PROJECTION_MANIFEST")
    }
    cache.hashes = manifest.hashes
  }
  if (!cache.hashes) return
  const contents = readFileSync(`${prefix(digest)}-${type}.json`)
  if (contents.length > 32 * 1024 * 1024 || checksum(contents) !== cache.hashes[type]) {
    throw Error("CATALOGUE_READ_PROJECTION_INTEGRITY")
  }
  return contents.toString("utf8")
}

export function nativeClubPlayerIds(selection: Catalogue, clubId: string) {
  const cache = cacheFor(selection)
  if (!cache.clubs) {
    const prepared = readPreparedProjection(selection, cache, "club-index")
    cache.clubs = prepared ? new Map<string, string[]>(JSON.parse(prepared)) : clubIndex(selection)
  }
  return cache.clubs.get(clubId) ?? []
}

export function selectionScalars(selection: Catalogue, projection: Projection, playerIds?: readonly string[]) {
  const cache = cacheFor(selection)
  if (playerIds && playerIds.length <= (projection === "clubs" ? 2_048 : 256)) {
    const ids = cache.ids ??= new Map(Object.entries(selection.players).map(entry => [entry[1].playerId, entry]))
    return JSON.stringify([...new Set(playerIds)].flatMap(id => {
      const entry = ids.get(id)
      return entry ? [encoders[projection](entry)] : []
    }))
  }
  return cache.scalars[projection] ??= readPreparedProjection(selection, cache, projection) ?? encodeProjection(selection, projection)
}

