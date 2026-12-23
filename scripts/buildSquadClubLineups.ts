import fs from 'node:fs'
import {createNativeLineupIndex} from '../lib/squadNativeLineup'
// Read only an already verified native parser output; never access the game or DB.
const [input,output]=process.argv.slice(2)
if (!input || !output) throw Error('Usage: buildSquadClubLineups <verified-native-input.json> <output.json>')
const data=createNativeLineupIndex(JSON.parse(fs.readFileSync(input,'utf8')))
fs.writeFileSync(output,JSON.stringify(data)+'\n')
console.log(JSON.stringify({version:data.version,sourceSha256:data.sourceSha256,clubs:Object.keys(data.clubs).length}))
