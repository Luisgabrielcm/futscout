import { readFileSync, existsSync } from "node:fs"
import { resolve } from "node:path"
import { parse } from "dotenv"

/** Local operational scripts only. No network, logging, or persistent env changes. */
export function loadOperationalEnv(root: string, target: Record<string, string | undefined> = process.env) {
  const local = resolve(root, ".env.local")
  const base = resolve(root, ".env")
  const values = { ...(existsSync(base) ? parse(readFileSync(base)) : {}), ...(existsSync(local) ? parse(readFileSync(local)) : {}) }
  for (const [key, value] of Object.entries(values)) if (target[key] === undefined) target[key] = value
  // An explicitly configured worktree key takes priority; never override connection variables.
  if (existsSync(local)) {
    const key = parse(readFileSync(local)).API_FOOTBALL_KEY
    if (key) target.API_FOOTBALL_KEY = key
  }
}
