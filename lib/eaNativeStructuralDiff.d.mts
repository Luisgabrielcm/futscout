type NativeInputShape = {
  version: string
  complete: boolean
  tables: readonly { name: string; records: readonly Record<string, string | number | boolean | null>[] }[]
}
export function compareNativeTables(previous: NativeInputShape, current: NativeInputShape): {
  changedPlayers: Map<string, Set<string>>
  changedTables: string[]
  schemaDifferences: unknown[]
  tables: Record<string, unknown>
}