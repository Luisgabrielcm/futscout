import "server-only"
import { projectPublicRead, publicRootProofScope } from './publicReadProjection.server'
import { prisma } from "../lib/prisma"
import { canonicalJson } from "../lib/clubContexts"
import { jointHash, jointReadConfiguration, jointReadManifest, jointTransferViews, validateJointTransferPayload, verifyJointReadIndex,
  type JointReadConfiguration, type JointReadIndexEntry, type JointReadManifest, type JointTransferPayload } from "../lib/jointTransferContexts"
import type { PrismaClient } from "../app/generated/prisma/client"
import { realGamePolicyHash, displayedGameMembership, projectedGameClubView } from "../lib/realGameProjection"
import { isRealOnlyTransferDecision, isGameClubSnapshotDecision, transferDecisionReadScope } from "../lib/transferReadScope"

export type JointSelection = { payload: JointTransferPayload; views: ReturnType<typeof jointTransferViews> }
// Process-local, bounded and partitioned by database client, approved root and UTC day.
// Only immutable bodies/views are cached; mutable selection pins and club identities are always read again.
const indexBodies = new WeakMap<object, Map<string, Map<string, JointSelection>>>()
class ApprovedIndexReadRace extends Error {
  constructor() { super("JOINT_APPROVED_INDEX_SELECTIONS_CHANGED") }
}

export async function readJointTransferSelections(ids?: readonly (string | null)[], db: Pick<PrismaClient, "playerClubContextSelection" | "club"> = prisma,
  env: Readonly<Record<string, string | undefined>> = process.env, asOf = new Date().toISOString().slice(0, 10)): Promise<Map<string, JointSelection>> {
  const configured = jointReadConfiguration(env)
  if (!configured) return new Map()
  const resolved = configured.source === "DATABASE_INDEX_FILE"
    ? { ...configured, source: "DATABASE_INDEX" as const,
      eaIds: (await import("./jointReadScopeFile.server")).loadJointReadScopeFile(configured.scopeHash) }
    : configured
  const config = resolved.source === "DATABASE_INDEX" && resolved.transitionFileHash
    ? { ...resolved, transitionHashes: (await import("./jointTransitionRootsFile.server")).loadJointTransitionRoots(resolved.transitionFileHash, resolved.eaIds, resolved.manifestHash) } : resolved
  try {
    return await readAuthenticatedSelections(ids, db, env, asOf, config)
  } catch (error) {
    // Only an authenticated transition may retry a header/body version race, once.
    if (config.source !== "DATABASE_INDEX" || !config.transitionHashes || !(error instanceof ApprovedIndexReadRace)) throw error
    return readAuthenticatedSelections(ids, db, env, asOf, config)
  }
}

async function readAuthenticatedSelections(ids: readonly (string | null)[] | undefined,
  db: Pick<PrismaClient, "playerClubContextSelection" | "club">, env: Readonly<Record<string, string | undefined>>,
  asOf: string, config: Exclude<JointReadConfiguration, { source: "DATABASE_INDEX_FILE" }>): Promise<Map<string, JointSelection>> {
  const configuredIds = config.source === "INLINE" ? config.manifest.entries.map(e => e.eaId) : config.eaIds
  const requested = ids ? new Set(ids) : null
  if (requested && !configuredIds.some(id => requested.has(id))) return new Map()
  let indexEntries: Map<string, JointReadIndexEntry> | null = null
  let cacheKey: string | null = null
  let cached: Map<string, JointSelection> | undefined
  if (config.source === "DATABASE_INDEX") {
    // One bounded metadata query authenticates the entire selection set. No JSON payload column is loaded here.
    const readHeaders=async(wanted: string[])=>{
    const headers = await db.playerClubContextSelection.findMany({ where: {
      eaPlayerId: { in: wanted }, player: { eaImportVisibility: "PUBLIC" },
    }, select: { eaPlayerId: true, revisionId: true, version: true, decisionReference: true,
      revision: { select: { eaPlayerId: true, contentHash: true, rosterReferenceId: true,
        rosterReference: { select: { id: true, contentHash: true } } } } } })
    const byId = new Map(headers.map(r => [r.eaPlayerId, r]))
    if (headers.length !== wanted.length || byId.size !== headers.length || headers.some(r =>
      r.revision.eaPlayerId !== r.eaPlayerId || r.revision.rosterReferenceId !== r.revision.rosterReference.id)) throw new Error("JOINT_APPROVED_INDEX_SELECTIONS_CHANGED")
    return wanted.map(eaId => {
      const r = byId.get(eaId)
      if (!r) throw new Error("JOINT_APPROVED_INDEX_SELECTIONS_CHANGED")
      return { eaId, selectionVersion: r.version, revisionId: r.revisionId, decisionReference: r.decisionReference,
        payloadHash: r.revision.contentHash, snapshotId: r.revision.rosterReferenceId, snapshotHash: r.revision.rosterReference.contentHash }
    })
    }
    let entries: JointReadIndexEntry[]|undefined
    const verifyRoot=async()=>{
      entries=await readHeaders(configuredIds)
      const index={version:2 as const,policyHash:realGamePolicyHash,entries}
      const authenticatedHash=config.transitionHashes?jointHash(index):config.manifestHash
      if(config.transitionHashes&&![config.manifestHash,...config.transitionHashes].includes(authenticatedHash))throw Error('JOINT_APPROVED_INDEX_CHANGED')
      verifyJointReadIndex(index,configuredIds,authenticatedHash)
      return {authenticatedHash}
    }
    // The certificate contains no provider payload or private evidence. Its key
    // includes the complete committed source generation; signed membership tables
    // are global dependencies, including changes to unrequested players. Strict
    // and transaction-owned readers always authenticate the whole root directly.
    const proof=db===prisma&&env===process.env&&publicRootProofScope()
      ? await projectPublicRead('membership:root-proof',[config.manifestHash,jointHash(configuredIds),config.transitionHashes??[]],verifyRoot)
      : await verifyRoot()
    const authenticatedHash=proof.authenticatedHash
    if(![config.manifestHash,...config.transitionHashes??[]].includes(authenticatedHash))throw Error('JOINT_APPROVED_INDEX_CHANGED')
    entries??=await readHeaders(configuredIds.filter(id=>!requested||requested.has(id)))
    cacheKey = `${authenticatedHash}:${asOf}`
    indexEntries = new Map(entries.map(e => [e.eaId, e]))
    // Keep this read's hits stable while another bounded request may evict
    // entries from the shared cache during the payload query below.
    const sharedBodies = indexBodies.get(db)?.get(cacheKey!)
    cached = sharedBodies && new Map([...sharedBodies].filter(([id]) => !requested || requested.has(id)))
  }
  // A root hash authenticates the whole ordered set, even for a single-profile request.
  const queryIds = config.source === "DATABASE" ? configuredIds : configuredIds.filter(id => !requested || requested.has(id))
  const missingIds = cacheKey ? queryIds.filter(id => !cached?.has(id)) : queryIds
  const rows = missingIds.length ? await db.playerClubContextSelection.findMany({ where: {
    eaPlayerId: { in: missingIds }, player: { eaImportVisibility: "PUBLIC" },
  }, include: { revision: { include: { rosterReference: true } } } }) : []
  let manifest: JointReadManifest
  const rowsById = new Map(rows.map(r => [r.eaPlayerId, r]))
  if (config.source === "DATABASE_INDEX") {
    if (rows.length !== missingIds.length || rowsById.size !== rows.length || missingIds.some(id => !rowsById.has(id))) throw new Error("JOINT_APPROVED_INDEX_SELECTIONS_CHANGED")
    manifest = { version: 1, decisionReference: "per-entry-index", entries: queryIds.map(eaId => {
      const entry = indexEntries!.get(eaId)!, row = rowsById.get(eaId)
      if (row && (row.version !== entry.selectionVersion || row.revisionId !== entry.revisionId)) {
        if (config.transitionHashes) throw new ApprovedIndexReadRace()
        throw new Error("JOINT_APPROVED_INDEX_SELECTIONS_CHANGED")
      }
      return { eaId, payloadHash: entry.payloadHash, snapshotHash: entry.snapshotHash, ...transferDecisionReadScope(entry.decisionReference) }
    }) }
  } else if (config.source === "DATABASE") {
    if (rows.length !== config.eaIds.length || new Set(rows.map(r => r.eaPlayerId)).size !== rows.length ||
      config.eaIds.some(id => !rows.some(r => r.eaPlayerId === id)) || rows.some(r => r.version !== config.selectionVersion))
      throw new Error("JOINT_APPROVED_SELECTION_SET_OR_VERSION_CHANGED")
    const reconstructed: JointReadManifest = { version: 1, decisionReference: rows[0].decisionReference,
      entries: config.eaIds.map(eaId => {
        const row = rows.find(r => r.eaPlayerId === eaId)!
        return { eaId, payloadHash: row.revision.contentHash, snapshotHash: row.revision.rosterReference.contentHash,
          ...transferDecisionReadScope(row.decisionReference) }
      }) }
    const verified = jointReadManifest({ ...env, JOINT_TRANSFER_READ_MANIFEST: JSON.stringify(reconstructed) })
    if (!verified || jointHash(verified) !== config.manifestHash) throw new Error("JOINT_APPROVED_MANIFEST_CHANGED")
    manifest = verified
  } else manifest = config.manifest
  const allowed = manifest.entries.filter(e => config.source === "DATABASE" || !ids || ids.includes(e.eaId))
  const result = new Map<string, JointSelection>()
  const verifiedBodies = new Map<string, JointSelection>()
  const clubIds = new Set<string>()
  for (const approved of allowed) {
    const hit = cached?.get(approved.eaId)
    // Payloads are detached once below before live club enrichment. Views
    // still need their own copy so callers cannot mutate the verified cache.
    if (hit) { result.set(approved.eaId, { payload: hit.payload, views: structuredClone(hit.views) }); continue }
    const selected = rowsById.get(approved.eaId)
    if (!selected) throw new Error("JOINT_APPROVED_SELECTION_MISSING")
    const revision = selected.revision, payload = revision.payload as unknown as JointTransferPayload
    validateJointTransferPayload(payload, approved.eaId)
    if (Boolean(payload.gameClubSnapshot) !== isGameClubSnapshotDecision(selected.decisionReference))
      throw new Error("GAME_CLUB_SNAPSHOT_READ_SCOPE_MISMATCH")
    if (selected.decisionReference !== (indexEntries?.get(approved.eaId)?.decisionReference ?? manifest.decisionReference) || revision.eaPlayerId !== approved.eaId || revision.contentHash !== approved.payloadHash ||
      jointHash(payload) !== approved.payloadHash || payload.game.snapshot.contentHash !== approved.snapshotHash ||
      revision.rosterReferenceId !== payload.game.snapshot.id || revision.rosterReference.contentHash !== approved.snapshotHash ||
      canonicalJson(revision.rosterReference.metadata) !== canonicalJson(payload.game.snapshot)) throw new Error("JOINT_APPROVED_PROVENANCE_CHANGED")
    if (payload.jointTransfer.futscoutProjection?.status === "READY" && approved.contexts.includes("REAL") && approved.gameView !== "FUTSCOUT_PROJECTED")
      throw new Error("JOINT_PROJECTION_REQUIRES_PAIRED_READERS")
    if (isRealOnlyTransferDecision(selected.decisionReference) &&
      (approved.contexts.length !== 1 || approved.contexts[0] !== "REAL" || approved.gameView === "FUTSCOUT_PROJECTED" || payload.jointTransfer.futscoutProjection))
      throw new Error("REAL_ONLY_READ_SCOPE_MISMATCH")
    const views = jointTransferViews(payload, asOf, approved.gameView ?? "EA_SNAPSHOT")
    if (approved.gameView === "FUTSCOUT_PROJECTED" && (!views.game || !views.real)) throw new Error("READY_JOINT_PROJECTION_REQUIRED")
    if (approved.contexts.includes("REAL") && !views.real) throw new Error("JOINT_APPROVED_REAL_CONTEXT_MISSING")
    result.set(approved.eaId, { payload, views: { ...views, game: approved.contexts.includes("GAME") ? views.game : null, real: approved.contexts.includes("REAL") ? views.real : null } })
    if (cacheKey) verifiedBodies.set(approved.eaId, structuredClone(result.get(approved.eaId)!))
  }
  const readMemberships = ({ payload, views }: JointSelection) => [
    ...views.game ? [payload.jointTransfer.game, payload.jointTransfer.futscoutProjection?.membership, payload.gameClubSnapshot?.membership] : [],
    ...views.real ? [payload.jointTransfer.real] : [],
  ]
  for (const s of result.values()) for (const m of readMemberships(s)) for (const c of [m?.club, m?.parentClub]) if (c) clubIds.add(c.id)
  const clubs = await db.club.findMany({ where: { id: { in: [...clubIds] }, eaImportVisibility: "PUBLIC" },
    select: { id: true, externalId: true, name: true, slug: true, league: { select: { id: true, name: true, slug: true } } } })
  const clubsById = new Map(clubs.map(c => [c.id, c]))
  // Metadata enrichment is a join by validated identity, not a change to the immutable source payload/hash.
  for (const [id, selected] of result) {
    const payload = structuredClone(selected.payload)
    for (const m of readMemberships({ ...selected, payload })) if (m) for (const key of ["club", "parentClub"] as const) {
      const c = m[key]
      if (!c) continue
      const live = clubsById.get(c.id)
      if (!live || live.externalId !== c.eaId) throw new Error("JOINT_READ_CLUB_IDENTITY_CHANGED")
      m[key] = { ...c, slug: live.slug, league: live.league }
    }
    const projected = payload.jointTransfer.futscoutProjection?.membership
    result.set(id, { payload, views: { ...selected.views, game: projectedGameClubView(selected.views.game, [projected?.club ?? null, projected?.parentClub ?? null]) } })
  }
  if (cacheKey && verifiedBodies.size) {
    const versions = indexBodies.get(db) ?? new Map<string, Map<string, JointSelection>>()
    const bodies = versions.get(cacheKey) ?? new Map<string, JointSelection>()
    for (const [id, selection] of verifiedBodies) bodies.set(id, selection)
    // Public bulk projections must not retain an entire catalogue of raw bodies
    // on every instance. Eviction changes no source validation or visible data.
    if(publicRootProofScope())while(bodies.size>1024)bodies.delete(bodies.keys().next().value!)
    versions.delete(cacheKey); versions.set(cacheKey, bodies)
    while (versions.size > 2) versions.delete(versions.keys().next().value!)
    indexBodies.set(db, versions)
  }
  return ids ? new Map([...result].filter(([id]) => ids.includes(id))) : result
}

/** Only presentation fields are projected. The database Player and economic inputs are never patched. */
export function applyJointPlayerPresentation<T extends { club: unknown; league?: string | null }>(player: T, selected: JointSelection | undefined, context: "GAME" | "REAL" = "GAME") {
  const membership = context === "GAME" ? selected && displayedGameMembership(selected.payload, selected.views.game) : selected?.payload.jointTransfer.real
  if (!selected || !membership || !(context === "GAME" ? selected.views.game : selected.views.real)) return player
  const club = membership.club
  return { ...player, transferContexts: selected.views, transferContext: context,
    club: club ? { id: club.id, slug: club.slug, name: (context === "GAME" ? selected.views.game : selected.views.real)?.playingClub?.name ?? club.name, imageUrl: null, asset: null } : null,
    league: club?.league?.name ?? null, leagueSlug: club?.league?.slug ?? null, leagueAsset: null, leagueLogoUrl: null }
}
