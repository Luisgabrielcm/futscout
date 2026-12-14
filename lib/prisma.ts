import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "../app/generated/prisma/client"
import { clubContextPreviewReadOnly, previewPooledConnectionString } from "./clubContextPreviewPolicy"
import { readOnlyPgAdapter } from "./readOnlyPgAdapter"

const connectionString = process.env.DATABASE_URL

if (!connectionString) {
  throw new Error(
    "DATABASE_URL não encontrada"
  )
}

const readOnly = clubContextPreviewReadOnly(process.env)
const previewSchema = process.env.FUTSCOUT_PREVIEW_SCHEMA
if (previewSchema && (!readOnly || previewSchema !== "squad1199_release_20261211")) throw Error("PREVIEW_SCHEMA_REQUIRES_ISOLATED_READ_ONLY_CONTEXT")
// Bound connection establishment/pool acquisition before BEGIN. Managed
// transaction timeouts do not bound an adapter-owned root read waiting here.
const officialAdapter = new PrismaPg({ connectionString: readOnly ? previewPooledConnectionString(connectionString) : connectionString,
  connectionTimeoutMillis: 5000 }, previewSchema ? { schema: previewSchema } : undefined)
const adapter = readOnly ? readOnlyPgAdapter(officialAdapter, previewSchema as "squad1199_release_20261211" | undefined) : officialAdapter

const globalForPrisma =
  globalThis as unknown as {
    prisma?: PrismaClient
    prismaReadOnly?: PrismaClient
  }

export const prisma =
  (readOnly ? globalForPrisma.prismaReadOnly : globalForPrisma.prisma) ??
  new PrismaClient({
    adapter,
  })

// Next can load this module through more than one server entry point. Keep one
// client/pool per process and access mode in production as well as development.
// Never disconnect it per request, or reuse the unrestricted client in Preview.
if (readOnly) globalForPrisma.prismaReadOnly = prisma
else globalForPrisma.prisma = prisma
