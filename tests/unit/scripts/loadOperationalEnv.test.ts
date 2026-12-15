import assert from "node:assert/strict"
import test from "node:test"
import { mkdtempSync, writeFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { loadOperationalEnv } from "../../../scripts/loadOperationalEnv"

test("worktree API key loads privately; existing connection variables remain unchanged", () => {
  const root = mkdtempSync(join(tmpdir(), "futscout-env-test-"))
  try {
    writeFileSync(join(root, ".env"), 'API_FOOTBALL_KEY=BASE_FIXTURE\nDATABASE_URL=base-fixture\n')
    writeFileSync(join(root, ".env.local"), 'API_FOOTBALL_KEY="LOCAL_FIXTURE"\nDATABASE_URL=local-fixture\n')
    const env = { API_FOOTBALL_KEY: "PROCESS_FIXTURE", DATABASE_URL: "existing-fixture" }
    loadOperationalEnv(root, env)
    assert.equal(env.API_FOOTBALL_KEY, "LOCAL_FIXTURE")
    assert.equal(env.DATABASE_URL, "existing-fixture")
  } finally { rmSync(root, { recursive: true }) }
})
