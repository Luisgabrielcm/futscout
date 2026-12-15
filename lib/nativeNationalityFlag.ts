import rows from './nativeCongoFlag.json'

// Native nation107 is CG, separately from nation110 (CD). Never reinterpret a bare country label.
export function nativeCongoFlag(eaId?: string, birthDate?: string | null): 'CG' | undefined {
  return eaId && birthDate && rows.some(row => row.eaId === eaId && row.birthDate === birthDate) ? 'CG' : undefined
}
