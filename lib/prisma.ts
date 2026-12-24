import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "../app/generated/prisma/client"
import { clubContextPreviewReadOnly, previewPooledConnectionString } from "./clubContextPreviewPolicy"
import { readOnlyPgAdapter } from "./readOnlyPgAdapter"
import { localReadPoolDiagnostics, localReadPoolOptions } from "./localReadPoolDiagnostics"
import { localReadVerifiedPool } from "./localReadVerifiedPool"
import { runtimeVerifiedPool } from "./runtimeVerifiedPool"
import {registerPublicReadClient} from './publicReadClientIdentity'

const connectionString = process.env.DATABASE_URL

if (!connectionString) {
  throw new Error(
    "DATABASE_URL não encontrada"
  )
}

const readOnly = clubContextPreviewReadOnly(process.env)
const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient; prismaReadOnly?: PrismaClient
  prismaPool?: ReturnType<typeof runtimeVerifiedPool>
  prismaReadOnlyPool?: ReturnType<typeof runtimeVerifiedPool>
}
const previewSchema = process.env.FUTSCOUT_PREVIEW_SCHEMA
if (previewSchema && (!readOnly || previewSchema !== "squad1199_release_20261211")) throw Error("PREVIEW_SCHEMA_REQUIRES_ISOLATED_READ_ONLY_CONTEXT")
const localPoolOptions = localReadPoolOptions()
const runtimeConnection = readOnly ? previewPooledConnectionString(connectionString) : connectionString
const existingPool=readOnly ? globalForPrisma.prismaReadOnlyPool : globalForPrisma.prismaPool
const managedPool=existingPool??localReadVerifiedPool(runtimeConnection)??runtimeVerifiedPool(runtimeConnection)
const officialAdapter = new PrismaPg(managedPool ?? {
  connectionString: runtimeConnection,
  // Bound acquisition on the pooled runtime URL when the database is unreachable.
  connectionTimeoutMillis: 8_000,
}, {
  ...(previewSchema ? {schema:previewSchema} : {}), ...(managedPool ? {disposeExternalPool:true} : {}),
})
const diagnosticAdapter = localReadPoolDiagnostics(officialAdapter, connectionString)
const adapter = readOnly ? readOnlyPgAdapter(diagnosticAdapter, previewSchema as "squad1199_release_20261211" | undefined) : officialAdapter

// Share the existing physical pool: no second pool, new credential, schema or
// privilege. The primary client owns its lifecycle. Unknown destinations retain
// their established reader rather than silently creating another pool.
export function joinedPublicReadAdapter() {
  if (!managedPool) return undefined
  const joined = new PrismaPg(managedPool, {
    ...(previewSchema ? {schema:previewSchema} : {}), disposeExternalPool:false,
  })
  const measured = localReadPoolDiagnostics(joined, connectionString!)
  return {pool:managedPool,adapter:readOnly ? readOnlyPgAdapter(measured, previewSchema as "squad1199_release_20261211" | undefined) : joined}
}

export const prisma =
  (readOnly ? globalForPrisma.prismaReadOnly : globalForPrisma.prisma) ??
  new PrismaClient({
    adapter,
  })

registerPublicReadClient(prisma)

if (!readOnly || process.env.NODE_ENV !== "production" || localPoolOptions.max !== undefined) {
  if (readOnly) globalForPrisma.prismaReadOnly = prisma
  else globalForPrisma.prisma = prisma
  if (readOnly) globalForPrisma.prismaReadOnlyPool=managedPool
  else globalForPrisma.prismaPool=managedPool
}
