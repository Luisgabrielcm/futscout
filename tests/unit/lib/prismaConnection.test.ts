import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { test } from "node:test"
import { runInNewContext } from "node:vm"
import ts from "typescript"
import * as previewPolicy from "../../../lib/clubContextPreviewPolicy"
import * as readOnlyAdapter from "../../../lib/readOnlyPgAdapter"

// Evaluate the real configuration in isolation: no real env, driver, client or network.
function loadConfiguration(path: string, env: Record<string, string | undefined>, events: unknown[], sharedGlobal?: object) {
  const fileName = resolve(path)
  const { outputText } = ts.transpileModule(readFileSync(fileName, "utf8"), {
    fileName,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  })
  const compiledModule = { exports: {} as Record<string, unknown> }
  const dependencies: Record<string, unknown> = {
    "./clubContextPreviewPolicy": previewPolicy,
    "./readOnlyPgAdapter": readOnlyAdapter,
    "@prisma/adapter-pg": {
      PrismaPg: class {
        constructor(public options: { connectionString: string }) { events.push(options.connectionString) }
      },
    },
    "../app/generated/prisma/client": {
      PrismaClient: class {
        constructor(public options: unknown) { events.push("client") }
      },
    },
    "dotenv/config": {},
    "prisma/config": { defineConfig: (config: unknown) => config },
    "./experiments/futscout-value-global-v01/staging-isolation": { rejectLegacyStaging: () => {} },
  }
  runInNewContext(outputText, {
    module: compiledModule, exports: compiledModule.exports, Error,
    process: { env: { ...env } },
    ...(sharedGlobal ? { globalThis: sharedGlobal } : {}),
    require: (name: string) => {
      if (!Object.hasOwn(dependencies, name)) throw new Error("Unmocked dependency: " + name)
      return dependencies[name]
    },
  }, { timeout: 5000 })
  return compiledModule.exports
}

test("production server entry points share one client, with read-only and normal pools isolated", () => {
  const shared = {}, events: unknown[] = []
  const normal = { NODE_ENV: "production", DATABASE_URL: "pooled-runtime-sentinel" }
  const first = loadConfiguration("lib/prisma.ts", normal, events)
  const second = loadConfiguration("lib/prisma.ts", normal, events, shared)
  const third = loadConfiguration("lib/prisma.ts", normal, events, shared)
  assert.equal(second.prisma, third.prisma)
  assert.notEqual(first.prisma, second.prisma)
  const preview = { ...normal, VERCEL_ENV: "preview", CLUB_CONTEXTS_PREVIEW_READ_ONLY: "1",
    DATABASE_URL: "postgresql://test:test@pooled.db.prisma.io/postgres" }
  const protectedFirst = loadConfiguration("lib/prisma.ts", preview, events, shared)
  const protectedSecond = loadConfiguration("lib/prisma.ts", preview, events, shared)
  assert.equal(protectedFirst.prisma, protectedSecond.prisma)
  assert.notEqual(protectedFirst.prisma, second.prisma)
  assert.equal(events.filter(x => x === "client").length, 3)
})

test("public Prisma adapter uses DATABASE_URL, never the available DIRECT_URL", () => {
  const events: unknown[] = []
  const result = loadConfiguration("lib/prisma.ts", {
    DATABASE_URL: "pooled-runtime-sentinel", DIRECT_URL: "direct-admin-sentinel",
  }, events)
  assert.deepEqual(events, ["pooled-runtime-sentinel", "client"])
  assert.ok(result.prisma)
  assert.equal((result.prisma as {options:{adapter:{options:{connectionTimeoutMillis:number}}}}).options.adapter.options.connectionTimeoutMillis,5000)
})

test("public Prisma runtime does not require DIRECT_URL", () => {
  const events: unknown[] = []
  loadConfiguration("lib/prisma.ts", { DATABASE_URL: "pooled-runtime-sentinel" }, events)
  assert.deepEqual(events, ["pooled-runtime-sentinel", "client"])
})

test("protected Preview config uses the real read-only wrapper and a local pooled URL without startup options", () => {
  const events: unknown[] = []
  const result = loadConfiguration("lib/prisma.ts", {
    VERCEL_ENV: "preview", CLUB_CONTEXTS_PREVIEW_READ_ONLY: "1",
    DATABASE_URL: "postgresql://test:test@pooled.db.prisma.io/postgres?options=-c%20default_transaction_read_only%3Don",
    DIRECT_URL: "direct-admin-sentinel",
  }, events)
  const actual = new URL(events[0] as string)
  assert.equal(actual.hostname, "pooled.db.prisma.io")
  assert.equal(actual.searchParams.has("options"), false)
  assert.equal(actual.searchParams.get("sslmode"), "verify-full")
  const client = result.prisma as { options: { adapter: { connect: unknown } } }
  assert.equal(typeof client.options.adapter.connect, "function")
  assert.equal(events[1], "client")
})

for (const missing of [undefined, ""]) {
  test(`DATABASE_URL ${missing === undefined ? "absent" : "empty"} fails before construction without leaking admin credentials`, () => {
    const events: unknown[] = []
    assert.throws(() => loadConfiguration("lib/prisma.ts", {
      DATABASE_URL: missing, DIRECT_URL: "secret-admin-sentinel",
    }, events), { message: "DATABASE_URL não encontrada" })
    assert.deepEqual(events, [])
  })
}

test("Prisma CLI keeps DIRECT_URL independently of the public runtime URL", () => {
  const result = loadConfiguration("prisma.config.ts", {
    DATABASE_URL: "pooled-runtime-sentinel", DIRECT_URL: "direct-admin-sentinel",
  }, [])
  const config = result.default as { datasource: { url?: string } }
  assert.equal(config.datasource.url, "direct-admin-sentinel")
})

test("Prisma config tolerates absent credentials without falling back to DATABASE_URL", () => {
  const result = loadConfiguration("prisma.config.ts", { DATABASE_URL: "pooled-runtime-sentinel" }, [])
  const config = result.default as { datasource: { url?: string } }
  assert.equal(config.datasource.url, undefined)
})
