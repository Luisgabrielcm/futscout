// Read the FC27 base template without editing the game, catalogue or database.
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const [kitRoot, output] = process.argv.slice(2)
if (!kitRoot || !output) throw new Error('usage: node scripts/extract-fc27-template-clubs.mjs KIT_ROOT OUTPUT_JSON')
const base = resolve(kitRoot)
const file = await readFile(resolve(base, 'templates/FC 27/fifa_ng_db.db'))
const sha = createHash('sha256').update(file).digest('hex')
if (sha !== '92938136ad6a0e1ba272cecf5df07ddc2a38bbe18913df5c5b253206acb18641') throw new Error('FC27 base template changed; review source before regenerating')
const { readTemplateDatabase } = await import(pathToFileURL(resolve(base, 'dist/index.js')).href)
const data = await readTemplateDatabase({ version: 'FC 27', tables: ['teams', 'starratingboundaries'] })
const tables = data.databases.flatMap(database => database.tables)
const teams = tables.find(table => table.name === 'teams')?.records
const bounds = tables.find(table => table.name === 'starratingboundaries')?.records
if (teams?.length !== 870 || bounds?.length !== 11) throw new Error('Unexpected FC27 club or star-boundary count')
await writeFile(output, JSON.stringify({ teams: teams.map(({ teamid, teamname, overallrating, gender }) => ({ teamid, teamname, overallrating, gender })), bounds }, null, 2))
