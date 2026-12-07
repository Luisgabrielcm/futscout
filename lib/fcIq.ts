export type FcIqRole = { code: number; position: string; name: string; familiarity: '+' | '++'; availableFocuses?: readonly string[]; assignedFocus: null; evidence: 'USER_TRANSCRIBED_VISUAL'; rosterVersion: '1199' }
// Exact observed raw codes only. Xbox/PC correspondence is USER_CONFIRMED; unknown counterparts remain unresolved.
export const FC_IQ_CODES: Readonly<Record<number, { position: string; name: string; familiarity: '+' | '++'; availableFocuses?: readonly string[] }>> = {
  "6": {
    "position": "LD",
    "name": "Ala atacante",
    "familiarity": "+"
  },
  "11": {
    "position": "ZAG",
    "name": "Defesa",
    "familiarity": "+",
    "availableFocuses": [
      "Defesa",
      "Equilibrado"
    ]
  },
  "13": {
    "position": "ZAG",
    "name": "Sai jogando",
    "familiarity": "+"
  },
  "18": {
    "position": "MC",
    "name": "Box-to-box",
    "familiarity": "+",
    "availableFocuses": [
      "Equilibrado",
      "Roubada de bola"
    ]
  },
  "20": {
    "position": "MC",
    "name": "Armador recuado",
    "familiarity": "+",
    "availableFocuses": [
      "Armação",
      "Defesa"
    ]
  },
  "23": {
    "position": "MD",
    "name": "Ala",
    "familiarity": "+"
  },
  "29": {
    "position": "ME",
    "name": "Armador aberto",
    "familiarity": "+",
    "availableFocuses": [
      "Armação",
      "Ataque"
    ]
  },
  "30": {
    "position": "ME",
    "name": "Corta pra dentro",
    "familiarity": "+",
    "availableFocuses": [
      "Equilibrado",
      "Ataque"
    ]
  },
  "31": {
    "position": "MEI",
    "name": "Armador",
    "familiarity": "+",
    "availableFocuses": [
      "Armação",
      "Equilibrado",
      "Deslocamento"
    ]
  },
  "38": {
    "position": "PE",
    "name": "Ala",
    "familiarity": "+"
  },
  "39": {
    "position": "PE",
    "name": "Corta pra dentro",
    "familiarity": "+",
    "availableFocuses": [
      "Ataque",
      "Equilibrado",
      "Deslocamento"
    ]
  },
  "43": {
    "position": "ATA",
    "name": "Falso 9",
    "familiarity": "+"
  },
  "49": {
    "position": "VOL",
    "name": "Volante oportunista",
    "familiarity": "+",
    "availableFocuses": [
      "Equilibrado"
    ]
  },
  "101": {
    "position": "GOL",
    "name": "Goleiro",
    "familiarity": "++"
  },
  "106": {
    "position": "LD",
    "name": "Ala atacante",
    "familiarity": "++"
  },
  "112": {
    "position": "ZAG",
    "name": "Marcador",
    "familiarity": "++",
    "availableFocuses": [
      "Equilibrado",
      "Combatividade"
    ]
  },
  "118": {
    "position": "MC",
    "name": "Box-to-box",
    "familiarity": "++"
  },
  "132": {
    "position": "MEI",
    "name": "Atacante sombra",
    "familiarity": "++"
  },
  "139": {
    "position": "PE",
    "name": "Corta pra dentro",
    "familiarity": "++"
  },
  "141": {
    "position": "ATA",
    "name": "Centroavante",
    "familiarity": "++"
  }
}
export function decodeFcIq(codes: readonly number[]) {
  if (!Array.isArray(codes) || codes.length > 9 || codes.some(c => !Number.isSafeInteger(c) || !((c>=0&&c<=49)||(c>=101&&c<=149)))) throw Error('FC_IQ_RAW_CODES_INVALID')
  const unique = [...new Set(codes.filter(c => c !== 0))]
  return { roles: unique.flatMap(code => FC_IQ_CODES[code] ? [{ code, ...FC_IQ_CODES[code], assignedFocus: null, evidence: 'USER_TRANSCRIBED_VISUAL' as const, rosterVersion: '1199' as const }] : []),
    unresolved: unique.filter(code => !FC_IQ_CODES[code]) }
}
