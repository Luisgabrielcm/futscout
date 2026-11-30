import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { verifyJointReadIndex, type JointReadIndex } from "../lib/jointTransferContexts"

// Supply the independently approved index hash from the private release receipt.
const [indexPath, expectedIndexHash, exportDirectory] = process.argv.slice(2)
if (!indexPath || !expectedIndexHash || !exportDirectory || process.argv.length !== 5)
  throw new Error("Expected index path, approved index hash and server export directory")
const index: JointReadIndex = JSON.parse(readFileSync(indexPath, "utf8"))
const ids = index.entries.map(entry => entry.eaId)
verifyJointReadIndex(index, ids, expectedIndexHash)
const contents = Buffer.from(ids.join(","), "ascii")
const hash = createHash("sha256").update(contents).digest("hex")
const directory = join(exportDirectory, "private", "joint-reader-scope")
mkdirSync(directory, { recursive: true, mode: 0o700 })
const file = join(directory, hash + ".ids")
try {
  writeFileSync(file, contents, { mode: 0o600, flag: "wx" })
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error
}
if (!contents.equals(readFileSync(file))) throw new Error("JOINT_SCOPE_FILE_COLLISION")
console.log(JSON.stringify({ reference: "file:v1:" + hash, readers: ids.length }))
