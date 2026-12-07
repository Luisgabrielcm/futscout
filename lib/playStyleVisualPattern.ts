/** Presentation evidence for FC27 roster 1199 only; never decodes or names internal Traits. */
export function matchesVisualAbsencePattern(raw: { trait1: number; trait2: number; icontrait1: number; icontrait2: number }, edition: string, roster: string) {
  if (edition !== 'FC27' || roster !== '1199') return false
  if (!Object.values(raw).every(n => Number.isSafeInteger(n) && n >= 0)) return false
  return raw.trait1 === 0 && raw.icontrait1 === 0 && raw.icontrait2 === 0 &&
    [256,512,2048,4096,768,2560,4608,6144,4864,6656].includes(raw.trait2)
}
