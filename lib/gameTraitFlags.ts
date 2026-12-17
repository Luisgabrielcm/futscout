import { FC27_TRAIT_FIELDS } from './fc27PlayStyleSemantics'
import type { SelectedEaRow } from './selectedEaCatalog.server'

export function gameTraitFlags(fields: Readonly<Record<string, unknown>>): SelectedEaRow['gameTraitFlags'] {
  const flags = FC27_TRAIT_FIELDS.map(field => fields[field])
  if (!flags.every((flag): flag is number => typeof flag === 'number' && Number.isInteger(flag)
    && flag >= -2147483648 && flag <= 4294967295)) return undefined
  return [flags[0], flags[1], flags[2], flags[3]]
}
