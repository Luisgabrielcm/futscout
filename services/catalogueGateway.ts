import { createHash, createPublicKey, verify as verifySignature } from 'node:crypto'

export const gatewayPath = '/api/internal/catalog-promotion'
const roles = {
  admit: 'admission',
  admitClubSnapshot: 'admission',
  observeClubSnapshot: 'admission',
  observeClubTrophies: 'admission',
  retire: 'admission',
  writerBind: 'admission',
  writerStage: 'admission',
  writerResolve: 'admission',
  runtimeProof: 'admission',
  publicReadPlan: 'admission',
  publicReadCompile: 'admission',
  publicReadConfigProof: 'admission',
  clubRenewalPreflight: 'admission',
  writerMarketGaps: 'admission',
  writerBindPlan: 'admission',
  writerRows: 'execution',
  writerPublish: 'execution',
  clubSnapshotPublish: 'execution',
  clubSnapshotRollback: 'execution',
  clubTrophyPublish: 'execution',
  clubTrophyRollback: 'execution',
  writerRollback: 'execution',
  claim: 'execution',
  owns: 'execution',
  step: 'execution',
  finish: 'execution',
  fence: 'recovery',
  reconcile: 'recovery',
} as const
type Operation = keyof typeof roles
type Role = (typeof roles)[Operation]
type Actor = { role: Role; publicKey: string }
export type GatewayCall = {
  actor: string
  nonce: string
  bodyHash: string
  op: Operation
  scope: string
  data: Record<string, unknown>
}
const fields = {
  admit: { release: 'hash', baseline: 'deployment', candidate: 'deployment' },
  admitClubSnapshot: { release: 'hash', deployment: 'deployment' },
  observeClubSnapshot: { release:'hash',owner:'uuid',writerNonce:'uuid',bodyHash:'hash',mode:'mode',leagueId:'counter',localLeague:'localLeague',expected:'clubPublication',revision:'counter',dependentHash:'hash' },
  observeClubTrophies: {release:'hash',owner:'uuid',writerNonce:'uuid',bodyHash:'hash',mode:'mode',edition:'trophyEdition',expected:'trophyPublication',revision:'nonnegative'},
  retire: { release: 'hash' },
  writerBind: { release: 'hash', previousSelection:'hash', candidateSelection:'hash', manifest:'manifest' },
  writerStage: { handoff:'hash', plan:'hash', build:'build', worker:'commit', run:'counter', attempt:'counter',
    source:'hash', baseline:'deployment', previousSelection:'hash', manifest:'manifest' },
  writerResolve: { eaIds:'eaIds' },
  clubRenewalPreflight: {deployment:'deployment',localLeague:'localLeague',manifest:'manifest'},
  runtimeProof: { deployment:'deployment', deploymentHost:'deploymentHost', names:'runtimeNames' },
  publicReadPlan: { deployment:'deployment', revision:'hash', group:'projectionGroup', cursor:'projectionCursor' },
  publicReadCompile: { deployment:'deployment', revision:'hash', manifest:'manifest' },
  publicReadConfigProof: { deployment:'deployment', names:'runtimeNames', expected:'hash' },
  writerMarketGaps: { eaIds:'eaIds' },
  writerBindPlan: { release:'hash', previousSelection:'hash', candidateSelection:'hash', manifest:'manifest', stageNonce:'uuid', handoff:'hash' },
  writerRows: { release:'hash',owner:'uuid' },
  writerPublish: { release:'hash',owner:'uuid' },
  clubSnapshotPublish: { release:'hash',owner:'uuid',packet:'clubPacket' },
  clubSnapshotRollback: { release:'hash',owner:'uuid',packet:'clubPacket' },
  clubTrophyPublish: {release:'hash',owner:'uuid',packet:'clubPacket'},
  clubTrophyRollback: {release:'hash',owner:'uuid',packet:'clubPacket'},
  writerRollback: { release:'hash',owner:'uuid',eaId:'eaId' },
  claim: { release: 'hash', owner: 'uuid', mode: 'mode', baseline: 'deployment', candidate: 'deployment' },
  owns: { release: 'hash', owner: 'uuid' },
  step: { release: 'hash', owner: 'uuid', step: 'step', transition: 'transition' },
  finish: { release: 'hash', owner: 'uuid', completed: 'boolean' },
  fence: { owner: 'uuid', evidence: 'hash' },
  reconcile: { owner: 'uuid', live: 'deployment', evidence: 'hash' },
} as const
const pattern = {
  projectionGroup: /^(player|club|league|membership)$/,
  projectionCursor: /^(?:START|[a-z0-9-]{1,180})$/,
  trophyEdition: /^cte-[a-f0-9]{64}$/,
  trophyPublication: /^(?:ctp-[a-f0-9]{64}|ABSENT)$/,
  nonnegative: /^(?:0|[1-9]\d{0,19})$/,
  localLeague: /^[A-Za-z0-9-]{1,100}$/,
  clubPublication: /^(?:cp-[a-f0-9]{64}|ABSENT)$/,
  hash: /^[a-f0-9]{64}$/,
  build: /^[1-9]\d{0,9}$/,
  commit: /^[a-f0-9]{40}$/,
  counter: /^[1-9]\d{0,19}$/,
  eaId: /^[1-9]\d{0,11}$/,
  eaIds: /^[1-9]\d{0,11}(?:,[1-9]\d{0,11}){0,499}$/,
  uuid: /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,
  deployment: /^dpl_[A-Za-z0-9]{6,100}$/,
  deploymentHost: /^[a-z0-9-]{10,180}\.vercel\.app$/,
  runtimeNames: /^[A-Z][A-Z0-9_]{0,95}(?:,[A-Z][A-Z0-9_]{0,95}){0,127}$/,
  mode: /^(publish|rollback)$/,
  step: /^(db-publish|alias-publish|alias-rollback|db-rollback-[1-9][0-9]{0,11})$/,
  transition: /^(OBSERVE|INTENT|CONFIRMED|CONFLICT)$/,
}
const keyId = /^[a-z0-9][a-z0-9-]{0,39}$/
const maxBody = 4096
const maxWriterBody = 950_000
const maxClubBody = 4_000_000
const digest = (value: string | Uint8Array) => createHash('sha256').update(value).digest('hex')
const reply = (status: number, code: string) => Response.json({ code }, { status, headers: { 'Cache-Control': 'no-store' } })

export function parseGatewayActors(json: string): Map<string, Actor> {
  const packet: unknown = JSON.parse(json)
  if (!packet || typeof packet !== 'object' || Array.isArray(packet)) throw Error('INVALID_CATALOGUE_ACTORS')
  const output = new Map<string, Actor>()
  const usedKeys = new Set()
  for (const [kid, actor] of Object.entries(packet)) {
    if (!keyId.test(kid) || !actor || !['admission','execution','recovery'].includes(actor.role) ||
        typeof actor.publicKey !== 'string' || actor.publicKey.length > 300) throw Error('INVALID_CATALOGUE_ACTORS')
    const key = createPublicKey(actor.publicKey)
    const canonical = key.export({ type: 'spki', format: 'der' }).toString('hex')
    if (key.asymmetricKeyType !== 'ed25519' || usedKeys.has(canonical)) throw Error('DUPLICATE_OR_INVALID_CATALOGUE_KEY')
    usedKeys.add(canonical)
    output.set(kid, actor)
  }
  if (new Set([...output.values()].map(r => r.role)).size !== 3 || output.size > 9) throw Error('INVALID_CATALOGUE_ACTORS')
  return output
}

export function gatewayScope(alias: string): string {
  if (!/^[a-z0-9-]+\.vercel\.app$/.test(alias)) throw Error('INVALID_CATALOGUE_ALIAS')
  return digest(JSON.stringify(['futscout-catalogue-alias', alias]))
}

async function readBody(request: Request, limit: number): Promise<Buffer | null> {
  const reader = request.body?.getReader()
  if (!reader) return null
  const chunks: Uint8Array[] = []
  let bytes = 0
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) return Buffer.concat(chunks)
      bytes += value.length
      if (bytes > limit) {
        await reader.cancel()
        return null
      }
      chunks.push(value)
    }
  } finally { reader.releaseLock() }
}

export function catalogueGateway({ actors, scope, dispatch, now = Date.now }: {
  actors: ReadonlyMap<string, Actor>
  scope: string
  dispatch: (call: GatewayCall) => Promise<unknown>
  now?: () => number
}) {
  return async (request: Request): Promise<Response> => {
    if (request.method !== 'POST' || new URL(request.url).pathname !== gatewayPath || new URL(request.url).search)
      return reply(404, 'NOT_FOUND')
    const kid = request.headers.get('x-futscout-key') ?? ''
    const nonce = request.headers.get('x-futscout-nonce') ?? ''
    const time = request.headers.get('x-futscout-time') ?? ''
    const signature = request.headers.get('x-futscout-signature') ?? ''
    const actor = actors.get(kid)
    const elapsed = now() - Number(time)
    if (!actor || !pattern.uuid.test(nonce) || !/^\d{13}$/.test(time) || elapsed < -5_000 || elapsed > 60_000 ||
        !/^[A-Za-z0-9_-]{86}$/.test(signature)) return reply(401, 'UNAUTHORIZED')
    if (request.headers.get('content-type') !== 'application/json') return reply(415, 'CONTENT_TYPE_REQUIRED')
    try {
      const buffer = await readBody(request, actor.role === 'execution' && request.headers.get('x-futscout-writer') === 'club-snapshots' ? maxClubBody :
        actor.role === 'admission' && request.headers.get('x-futscout-writer') === '1' ? maxWriterBody : maxBody)
      if (!buffer) return reply(413, 'INVALID_BODY_SIZE')
      const bodyHash = digest(buffer)
      const signed = ['futscout-catalogue-v1','POST',gatewayPath,scope,kid,nonce,time,bodyHash].join('\n')
      if (!verifySignature(null, Buffer.from(signed), actor.publicKey, Buffer.from(signature,'base64url')))
        return reply(401, 'UNAUTHORIZED')
      let data: Record<string, unknown>
      try { data = JSON.parse(buffer.toString('utf8')) } catch { return reply(400,'INVALID_BODY') }
      if (!data || typeof data !== 'object' || Array.isArray(data) || typeof data.op !== 'string' || !Object.hasOwn(roles,data.op))
        return reply(400,'INVALID_OPERATION')
      const op = data.op as Operation
      if (actor.role !== roles[op]) return reply(403,'OPERATION_NOT_PERMITTED')
      const spec = Object.entries(fields[op])
      if (Object.keys(data).length !== spec.length + 1 || spec.some(([name, type]) => {
        const value = data[name]
        if (type === 'clubPacket') return typeof value !== 'string' || Buffer.byteLength(value) > maxClubBody
        if (type === 'manifest') return typeof value !== 'string' || Buffer.byteLength(value) > 800_000
        return type === 'boolean' ? typeof value !== 'boolean' : typeof value !== 'string' || !pattern[type].test(value)
      })) return reply(400,'INVALID_ARGUMENTS')
      const result = await dispatch({ actor:kid,nonce,bodyHash,op,scope,data })
      if (result === null) return reply(409,'REPLAY_MISMATCH')
      return Response.json({result}, {headers:{'Cache-Control':'no-store'}})
    } catch {
      return reply(503,'RECONCILE_BEFORE_RETRY')
    }
  }
}
