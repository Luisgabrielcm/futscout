import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const knownKeys = { players:['playerid'], teams:['teamid'], leagues:['leagueid'], playernames:['nameid'],
  dcplayernames:['nameid'], teamplayerlinks:['teamid','playerid'], leagueteamlinks:['leagueid','teamid'],
  playerloans:['playerid'] }
const sha = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const own = (row, key) => Object.hasOwn(row,key)
const validLabel = value => /^[a-zA-Z][a-zA-Z0-9_]{0,100}$/.test(value) &&
  !['constructor','prototype','__proto__'].includes(value)
const scalar = value => value === null || typeof value === 'string' || typeof value === 'boolean' ||
  (typeof value === 'number' && Number.isFinite(value))
const valueType = value => value === null ? 'null' : typeof value
const stableRow = row => Object.fromEntries(Object.entries(row).sort(([a],[b]) => a.localeCompare(b)))

function tableMap(input){
  assert(input.complete && Array.isArray(input.tables), 'NATIVE_STRUCTURAL_INCOMPLETE')
  const map = new Map()
  for (const {name,records,fields = []} of input.tables) {
    assert(validLabel(name) && !map.has(name) && Array.isArray(records), 'NATIVE_STRUCTURAL_TABLE_INVALID')
    const types = Object.create(null)
    for (const row of records) {
      assert(row && typeof row === 'object' && !Array.isArray(row), 'NATIVE_STRUCTURAL_ROW_INVALID')
      for (const [key,value] of Object.entries(row)) {
        assert(validLabel(key) && scalar(value), 'NATIVE_STRUCTURAL_FIELD_INVALID')
        const observedTypes = types[key] ??= new Set()
        observedTypes.add(valueType(value))
      }
    }
    const layout = Object.fromEntries(fields.map(({name,shortName,type,typeCode,bitOffset,depth,rangeLow,rangeHigh}) =>
      [name,{shortName,type,typeCode,bitOffset,depth,rangeLow,rangeHigh}]))
    const columns = Object.fromEntries([...new Set([...Object.keys(types),...Object.keys(layout)])].sort()
      .map(key=>[key,layout[key] ?? [...types[key]].sort()]))
    map.set(name,{records,columns})
  }
  return map
}

function index(records, keys){
  const rows = new Map()
  for(const row of records){
    if(keys.some(key=>!own(row,key) || row[key] === null))return null
    const id=JSON.stringify(keys.map(key=>row[key]))
    if(rows.has(id))return null
    rows.set(id,row)
  }
  return rows
}

const rowDigest = row => sha(stableRow(row))

export function compareNativeTables(previous,current){
  const before=tableMap(previous),after=tableMap(current)
  const tables={}
  const changedPlayers=new Map()
  const schemaDifferences=[]
  for(const name of [...new Set([...before.keys(),...after.keys()])].sort()){
    const left=before.get(name),right=after.get(name)
    if(!left||!right){
      schemaDifferences.push({table:name,kind:left?'TABLE_REMOVED':'TABLE_ADDED',columns:(right??left).columns})
    }
    const a=left?.records??[],b=right?.records??[]
    const old=left?.columns??{},next=right?.columns??{}
    for(const field of [...new Set([...Object.keys(old),...Object.keys(next)])].sort()){
      if(sha(old[field]??null)!==sha(next[field]??null))schemaDifferences.push({
        table:name,field,kind:!own(old,field)?'FIELD_ADDED':!own(next,field)?'FIELD_REMOVED':'FIELD_TYPES_CHANGED',
        before:old[field]??[],after:next[field]??[],
      })
    }
    const counts={addedRows:0,removedRows:0,changedRows:0,fields:Object.create(null)}
    const isPlayerScoped=own(next,"playerid") || own(old,"playerid")
    const keys=own(knownKeys,name)?knownKeys[name]:isPlayerScoped?["playerid"]:null
    const ai=keys&&index(a,keys),bi=keys&&index(b,keys)
    if(!ai||!bi){
      const frequency=new Map()
      for(const [rows,delta] of [[a,-1],[b,1]])for(const row of rows){
        const h=rowDigest(row)
        const entry=frequency.get(h)??{count:0,row}
        entry.count+=delta
        frequency.set(h,entry)
      }
      for(const {count,row} of frequency.values()){
        if(count===0)continue
        if(count>0)counts.addedRows+=count
        else counts.removedRows-=count
        for(const field of Object.keys(row)){
          const bucket=counts.fields[field]??={added:0,removed:0,updated:0}
          bucket[count>0?"added":"removed"]+=Math.abs(count)
        }
        if(row.playerid!==undefined&&row.playerid!==null){
          const id=String(row.playerid), changed=changedPlayers.get(id)??new Set()
          for(const field of Object.keys(row))changed.add(name+"."+field)
          changedPlayers.set(id,changed)
        }
      }
      tables[name]={...counts,method:'ROW_MULTISET',columns:next}
      continue
    }
    for(const id of new Set([...ai.keys(),...bi.keys()])){
      const x=ai.get(id),y=bi.get(id)
      if(!x||!y){
        if(y)counts.addedRows++
        else counts.removedRows++
      }
      const fields=[]
      for(const key of new Set([...Object.keys(x??{}),...Object.keys(y??{})])){
        const inX=x&&own(x,key),inY=y&&own(y,key)
        if(inX&&inY&&Object.is(x[key],y[key]))continue
        const bucket=counts.fields[key]??={added:0,removed:0,updated:0}
        if(!inX)bucket.added++
        else if(!inY)bucket.removed++
        else bucket.updated++
        fields.push(key)
      }
      if(x&&y&&fields.length)counts.changedRows++
      const pid=(y??x)?.playerid
      if(pid!==undefined&&fields.length){
        const set=changedPlayers.get(String(pid))??new Set()
        for(const field of fields)set.add(name+'.'+field)
        changedPlayers.set(String(pid),set)
      }
    }
    tables[name]={...counts,method:'NATIVE_KEY',columns:next}
  }
  return {beforeVersion:previous.version,afterVersion:current.version,tables,schemaDifferences,changedPlayers,
    changedTables:Object.entries(tables).filter(([,t])=>t.addedRows+t.removedRows+t.changedRows>0).map(([key])=>key)}
}