import { resolve } from "node:path"
import { loadOperationalEnv } from "./loadOperationalEnv"
loadOperationalEnv(resolve(__dirname, ".."))
