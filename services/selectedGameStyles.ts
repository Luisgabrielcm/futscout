import { decodeFC27PlayStyles, explicitPlayStyle } from '../lib/fc27PlayStyleSemantics'
import dictionary from '../lib/fc27OfficialPlayStyleMasks.json'
import type { SelectedEaCatalog, SelectedEaRow } from '../lib/selectedEaCatalog.server'
import type { PlayerPlayStyle } from '../types/player'
import { careerTraitMask } from '../lib/fc27CareerTraits'

const official = dictionary.map(explicitPlayStyle)
type TraitState = ReturnType<typeof decodeFC27PlayStyles>
const cache = new WeakMap<SelectedEaRow, TraitState>()

export function selectedTraitState(row: SelectedEaRow | null): TraitState | null {
  if (!row?.gameTraitFlags) return null
  const saved = cache.get(row)
  if (saved) return saved
  const [trait1, trait2, icontrait1, icontrait2] = row.gameTraitFlags
  const decoded = decodeFC27PlayStyles({ trait1, trait2: (trait2 & ~careerTraitMask) >>> 0, icontrait1, icontrait2 }, official)
  cache.set(row, decoded)
  return decoded
}

export function selectedGameStyles(row: SelectedEaRow | null): PlayerPlayStyle[] | null {
  const decoded = selectedTraitState(row)
  if (!decoded) return null
  const byCode = new Map<string, PlayerPlayStyle>()
  for (const style of decoded.relations) {
    if (!byCode.has(style.code) || style.level === 'plus') {
      byCode.set(style.code, { id: style.code, name: style.name, level: style.level })
    }
  }
  return [...byCode.values()]
}

const styleIndexes = new WeakMap<SelectedEaCatalog, Map<string, string[]>>()

export function selectedGameStylePlayers(selection: SelectedEaCatalog, code: string, level?: string) {
  let index = styleIndexes.get(selection)
  if (!index) {
    index = new Map()
    for (const row of Object.values(selection.players)) {
      for (const style of selectedGameStyles(row) ?? []) {
        for (const key of [style.id, `${style.id}:${style.level}`]) {
          const ids = index.get(key)
          if (ids) ids.push(row.playerId)
          else index.set(key, [row.playerId])
        }
      }
    }
    styleIndexes.set(selection, index)
  }
  return index.get(level ? `${code}:${level}` : code) ?? []
}
