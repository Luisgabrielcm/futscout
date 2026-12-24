import type { PrismaClient, Prisma } from "../app/generated/prisma/client"

// Throw a private per-invocation sentinel AFTER reading. Prisma then takes its rollback path,
// including on success/early return. Never issue ROLLBACK manually inside a managed transaction.
export async function withPrismaReadOnly<T>(db: Pick<PrismaClient, "$transaction">,
  read: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return withReadOnlySnapshot(run=>db.$transaction(run,READ_ONLY_SNAPSHOT_OPTIONS),read)
}

export const READ_ONLY_SNAPSHOT_OPTIONS={isolationLevel:'RepeatableRead',maxWait:5000,timeout:60000} as const
type ReadOnlyControls={
  $executeRawUnsafe:(query:string)=>Promise<unknown>
  $queryRawUnsafe:<T=unknown>(query:string)=>Promise<T>
}
// Same verified SET/SHOW/rollback protocol for either generated read client.
// The provider owns transaction creation; no caller SQL is replayed here.
export async function withReadOnlySnapshot<T,Tx extends ReadOnlyControls>(
  snapshot:(run:(tx:Tx)=>Promise<void>)=>Promise<unknown>,read:(tx:Tx)=>Promise<T>):Promise<T> {
  const finished = new Error("READ_ONLY_FINISHED")
  let value: T
  let completed = false
  try {
    await snapshot(async tx => {
      await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY")
      const flags = await tx.$queryRawUnsafe<{ transaction_read_only: string }[]>("SHOW transaction_read_only")
      if (flags[0]?.transaction_read_only !== "on") throw new Error("READ_ONLY_REQUIRED")
      value = await read(tx)
      completed = true
      throw finished
    })
  } catch (error) {
    if (error === finished && completed) return value!
    throw error // Real query/rollback errors must never be mistaken for successful completion.
  }
  throw new Error("READ_ONLY_TRANSACTION_DID_NOT_ROLL_BACK")
}

// Only idempotent catalogue reads can be repeated after a pooled connection closes.
export async function readCatalogueQuery<T>(read: () => Promise<T>): Promise<T> {
  return recoverCatalogueQuery(read, true)
}

async function recoverCatalogueQuery<T>(read: () => Promise<T>, reconnect: boolean): Promise<T> {
  try {
    return await read()
  } catch (error) {
    const failure = error as { code?: unknown; message?: unknown; meta?: { code?: unknown; driverAdapterError?: {
      cause?: { kind?: unknown; originalCode?: unknown; originalMessage?: unknown }
    } } } | null
    const cause = failure?.meta?.driverAdapterError?.cause
    const state = cause?.originalCode ?? failure?.meta?.code
    const messages = [cause?.originalMessage, failure?.message]
    const recovering = state === "57P03" || messages.some(message =>
      typeof message === "string" && message.includes("the database system is in recovery mode"))
    if (recovering) {
      console.warn("FUTSCOUT_CATALOGUE_READ_RETRY", "DATABASE_RECOVERY")
      await new Promise(resolve => setTimeout(resolve, 15_000 + Math.random() * 1000))
      return read()
    }
    const poolerLostServer = (state === "08P01" || typeof failure?.message === "string" && failure.message.includes("08P01")) &&
      messages.some(message => typeof message === "string" && message.includes("server conn crashed?"))
    const closed = failure?.code === "P1017" || failure?.message === "Connection terminated unexpectedly" ||
      ((failure?.code === "P2010" || failure?.code === "P2039") && (
      cause?.kind === "ConnectionClosed" ||
      state === "08003" || state === "08006" || state === "57P01" || state === "ECONNRESET" || poolerLostServer
    ))
    const unavailable = failure?.code === "P2028" && typeof failure.message === "string" &&
      failure.message.includes("Unable to start a transaction in the given time")
    if (!reconnect || !closed && !unavailable) throw error
    console.warn("FUTSCOUT_CATALOGUE_READ_RETRY", closed ? "CONNECTION_CLOSED" : "TRANSACTION_START_TIMEOUT")
    await new Promise(resolve => setTimeout(resolve, 400 + Math.random() * 200))
    return recoverCatalogueQuery(read, false)
  }
}
