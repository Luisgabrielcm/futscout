export type FcIqRole = { code: number; position: string; name: string; familiarity: '+' | '++'; availableFocuses?: readonly string[]; focusEvidence?: 'NATIVE_ENUM_LOCALIZATION_CORROBORATED'; assignedFocus: null; evidence: 'USER_TRANSCRIBED_VISUAL' | 'NATIVE_ROSTER_CODE'; rosterVersion: string }
export type FcIqView = { status: 'SPECIALIZED' | 'NO_SPECIALIZATION' | 'UNAVAILABLE' | 'WITHHELD_CONFLICT'; roles: FcIqRole[]; unresolved: number[] }
export function fcIqView(codes: readonly number[]): FcIqView {
  const decoded = decodeFcIq(codes)
  return { ...decoded, status: decoded.roles.length ? 'SPECIALIZED' : decoded.unresolved.length ? 'UNAVAILABLE' : 'NO_SPECIALIZATION' }
}
export function fcIqStatusText(status: FcIqView['status'], locale: 'pt' | 'en') {
  const labels = {
    SPECIALIZED: ['Especializações Role+ / Role++', 'Role+ / Role++ specializations'],
    NO_SPECIALIZATION: ['Sem especialização Role+ ou Role++ registrada nesta fonte. Isso não significa ausência de funções básicas.', 'No Role+ or Role++ specialization recorded in this source. This does not mean no basic roles.'],
    UNAVAILABLE: ['Informação de especialização tática indisponível. Não é confirmação de ausência de Role+ ou Role++.', 'Tactical specialization information unavailable. This does not confirm the absence of Role+ or Role++.'],
    WITHHELD_CONFLICT: ['Informação retida por conflito de identidade. Isso não significa ausência de funções táticas.', 'Information withheld due to an identity conflict. This does not mean no tactical roles.'],
  }
  return labels[status][locale === 'pt' ? 0 : 1]
}
// Exact observed raw codes only. Xbox/PC correspondence is USER_CONFIRMED; unused counterparts remain unresolved.
// 99-photo evidence and order-independent intersection proof: docs/fc27-fciq-xbox99-20261207.md.
export const FC_IQ_CODES: Readonly<Record<number, { position: string; name: string; familiarity: '+' | '++'; availableFocuses?: readonly string[]; focusEvidence?: 'NATIVE_ENUM_LOCALIZATION_CORROBORATED' }>> = {
  "1": {
    "position": "GOL",
    "name": "Goleiro",
    "familiarity": "+",
    "availableFocuses": [
      "Defesa",
      "Equilibrado"
    ]
  },
  "2": {
    "position": "GOL",
    "name": "Goleiro-líbero",
    "familiarity": "+",
    "availableFocuses": [
      "Equilibrado",
      "Armação"
    ]
  },
  "3": {
    "position": "LD",
    "name": "Lateral",
    "familiarity": "+",
    "availableFocuses": [
      "Defesa",
      "Equilibrado",
      "Versátil"
    ]
  },
  "4": {
    "position": "LD",
    "name": "Lateral invertido",
    "familiarity": "+",
    "availableFocuses": [
      "Defesa",
      "Equilibrado"
    ]
  },
  "5": {
    "position": "LD",
    "name": "Ala",
    "familiarity": "+",
    "availableFocuses": [
      "Equilibrado",
      "Apoio"
    ]
  },
  "6": {
    "position": "LD",
    "name": "Ala atacante",
    "familiarity": "+",
    "availableFocuses": [
      "Apoio",
      "Ataque"
    ]
  },
  "7": {
    "position": "LE",
    "name": "Lateral",
    "familiarity": "+",
    "availableFocuses": [
      "Defesa",
      "Equilibrado",
      "Versátil"
    ]
  },
  "8": {
    "position": "LE",
    "name": "Lateral invertido",
    "familiarity": "+",
    "availableFocuses": [
      "Defesa",
      "Equilibrado"
    ]
  },
  "9": {
    "position": "LE",
    "name": "Ala",
    "familiarity": "+",
    "availableFocuses": [
      "Equilibrado",
      "Apoio"
    ]
  },
  "10": {
    "position": "LE",
    "name": "Ala atacante",
    "familiarity": "+",
    "availableFocuses": [
      "Apoio",
      "Ataque"
    ]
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
  "12": {
    "position": "ZAG",
    "name": "Marcador",
    "familiarity": "+",
    "availableFocuses": [
      "Equilibrado",
      "Combatividade"
    ]
  },
  "13": {
    "position": "ZAG",
    "name": "Sai jogando",
    "familiarity": "+",
    "availableFocuses": [
      "Defesa",
      "Armação",
      "Combatividade"
    ]
  },
  "14": {
    "position": "VOL",
    "name": "Contenção",
    "familiarity": "+",
    "availableFocuses": [
      "Defesa",
      "Roubada de bola",
      "Deslocamento"
    ]
  },
  "15": {
    "position": "VOL",
    "name": "Zaga",
    "familiarity": "+",
    "availableFocuses": [
      "Defesa"
    ]
  },
  "16": {
    "position": "VOL",
    "name": "Armador recuado",
    "familiarity": "+",
    "availableFocuses": [
      "Armação",
      "Defesa",
      "Deslocamento"
    ]
  },
  "17": {
    "position": "VOL",
    "name": "Meia pelas laterais",
    "familiarity": "+",
    "availableFocuses": [
      "Defesa",
      "Armação"
    ]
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
  "19": {
    "position": "MC",
    "name": "Contenção",
    "familiarity": "+",
    "availableFocuses": [
      "Defesa",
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
  "21": {
    "position": "MC",
    "name": "Armador",
    "familiarity": "+",
    "availableFocuses": [
      "Ataque",
      "Deslocamento"
    ]
  },
  "22": {
    "position": "MC",
    "name": "Meia pelas pontas",
    "familiarity": "+",
    "availableFocuses": [
      "Ataque",
      "Equilibrado",
      "Apoio"
    ]
  },
  "23": {
    "position": "MD",
    "name": "Ala",
    "familiarity": "+",
    "availableFocuses": [
      "Equilibrado",
      "Ataque"
    ]
  },
  "24": {
    "position": "MD",
    "name": "Meia aberto",
    "familiarity": "+",
    "availableFocuses": [
      "Apoio",
      "Defesa",
      "Armação"
    ]
  },
  "25": {
    "position": "MD",
    "name": "Armador aberto",
    "familiarity": "+",
    "availableFocuses": [
      "Armação",
      "Ataque"
    ]
  },
  "26": {
    "position": "MD",
    "name": "Corta pra dentro",
    "familiarity": "+",
    "availableFocuses": [
      "Equilibrado",
      "Ataque"
    ]
  },
  "27": {
    "position": "ME",
    "name": "Ala",
    "familiarity": "+",
    "availableFocuses": [
      "Equilibrado",
      "Ataque"
    ]
  },
  "28": {
    "position": "ME",
    "name": "Meia aberto",
    "familiarity": "+",
    "availableFocuses": [
      "Apoio",
      "Defesa",
      "Armação"
    ]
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
  "32": {
    "position": "MEI",
    "name": "Atacante sombra",
    "familiarity": "+",
    "availableFocuses": [
      "Ataque"
    ]
  },
  "33": {
    "position": "MEI",
    "name": "Meia pelas pontas",
    "familiarity": "+",
    "availableFocuses": [
      "Ataque",
      "Equilibrado",
      "Deslocamento"
    ]
  },
  "34": {
    "position": "MEI",
    "name": "Camisa 10 clássico",
    "familiarity": "+",
    "availableFocuses": [
      "Ataque",
      "Com abertura",
      "Versátil"
    ]
  },
  "35": {
    "position": "PD",
    "name": "Ala",
    "familiarity": "+",
    "availableFocuses": [
      "Equilibrado",
      "Ataque",
      "Versátil"
    ]
  },
  "36": {
    "position": "PD",
    "name": "Corta pra dentro",
    "familiarity": "+",
    "availableFocuses": [
      "Ataque",
      "Equilibrado",
      "Deslocamento"
    ]
  },
  "37": {
    "position": "PD",
    "name": "Armador aberto",
    "familiarity": "+",
    "availableFocuses": [
      "Armação",
      "Ataque"
    ]
  },
  "38": {
    "position": "PE",
    "name": "Ala",
    "familiarity": "+",
    "availableFocuses": ["Equilibrado","Ataque","Versátil"],
    "focusEvidence": "NATIVE_ENUM_LOCALIZATION_CORROBORATED"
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
  "40": {
    "position": "PE",
    "name": "Armador aberto",
    "familiarity": "+",
    "availableFocuses": [
      "Armação",
      "Ataque"
    ]
  },
  "41": {
    "position": "ATA",
    "name": "Centroavante",
    "familiarity": "+",
    "availableFocuses": [
      "Ataque",
      "Apoio",
      "Versátil"
    ]
  },
  "42": {
    "position": "ATA",
    "name": "Oportunista",
    "familiarity": "+",
    "availableFocuses": [
      "Ataque",
      "Apoio",
      "Versátil"
    ]
  },
  "43": {
    "position": "ATA",
    "name": "Falso 9",
    "familiarity": "+",
    "availableFocuses": [
      "Armação",
      "Ataque"
    ]
  },
  "44": {
    "position": "ATA",
    "name": "Pivô",
    "familiarity": "+",
    "availableFocuses": [
      "Ataque",
      "Equilibrado",
      "Com abertura"
    ]
  },
  "45": {
    "position": "GOL",
    "name": "Goleiro-linha",
    "familiarity": "+",
    "availableFocuses": [
      "Armação"
    ]
  },
  "46": {
    "position": "LD",
    "name": "Ala invertido",
    "familiarity": "+",
    "availableFocuses": [
      "Armação",
      "Ataque"
    ]
  },
  "47": {
    "position": "LE",
    "name": "Ala invertido",
    "familiarity": "+",
    "availableFocuses": [
      "Armação",
      "Ataque"
    ]
  },
  "48": {
    "position": "ZAG",
    "name": "Zagueiro aberto",
    "familiarity": "+",
    "availableFocuses": [
      "Defesa",
      "Combatividade",
      "Apoio"
    ]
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
    "familiarity": "++",
    "availableFocuses": ["Defesa","Equilibrado"],
    "focusEvidence": "NATIVE_ENUM_LOCALIZATION_CORROBORATED"
  },
  "102": {
    "position": "GOL",
    "name": "Goleiro-líbero",
    "familiarity": "++",
    "availableFocuses": [
      "Equilibrado",
      "Armação"
    ]
  },
  "103": {
    "position": "LD",
    "name": "Lateral",
    "familiarity": "++",
    "availableFocuses": [
      "Defesa",
      "Equilibrado",
      "Versátil"
    ]
  },
  "104": {
    "position": "LD",
    "name": "Lateral invertido",
    "familiarity": "++",
    "availableFocuses": [
      "Defesa",
      "Equilibrado"
    ]
  },
  "105": {
    "position": "LD",
    "name": "Ala",
    "familiarity": "++",
    "availableFocuses": [
      "Equilibrado",
      "Apoio"
    ]
  },
  "106": {
    "position": "LD",
    "name": "Ala atacante",
    "familiarity": "++",
    "availableFocuses": [
      "Apoio",
      "Ataque"
    ]
  },
  "108": {
    "position": "LE",
    "name": "Lateral invertido",
    "familiarity": "++",
    "availableFocuses": [
      "Defesa",
      "Equilibrado"
    ]
  },
  "109": {
    "position": "LE",
    "name": "Ala",
    "familiarity": "++",
    "availableFocuses": [
      "Equilibrado",
      "Apoio"
    ]
  },
  "110": {
    "position": "LE",
    "name": "Ala atacante",
    "familiarity": "++",
    "availableFocuses": [
      "Apoio",
      "Ataque"
    ]
  },
  "111": {
    "position": "ZAG",
    "name": "Defesa",
    "familiarity": "++",
    "availableFocuses": [
      "Defesa",
      "Equilibrado"
    ]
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
  "113": {
    "position": "ZAG",
    "name": "Sai jogando",
    "familiarity": "++",
    "availableFocuses": [
      "Defesa",
      "Armação",
      "Combatividade"
    ]
  },
  "114": {
    "position": "VOL",
    "name": "Contenção",
    "familiarity": "++",
    "availableFocuses": [
      "Defesa",
      "Roubada de bola",
      "Deslocamento"
    ]
  },
  "116": {
    "position": "VOL",
    "name": "Armador recuado",
    "familiarity": "++",
    "availableFocuses": [
      "Armação",
      "Defesa",
      "Deslocamento"
    ]
  },
  "117": {
    "position": "VOL",
    "name": "Meia pelas laterais",
    "familiarity": "++",
    "availableFocuses": [
      "Defesa",
      "Armação"
    ]
  },
  "118": {
    "position": "MC",
    "name": "Box-to-box",
    "familiarity": "++",
    "availableFocuses": [
      "Equilibrado",
      "Roubada de bola"
    ]
  },
  "120": {
    "position": "MC",
    "name": "Armador recuado",
    "familiarity": "++",
    "availableFocuses": [
      "Armação",
      "Defesa"
    ]
  },
  "121": {
    "position": "MC",
    "name": "Armador",
    "familiarity": "++",
    "availableFocuses": [
      "Ataque",
      "Deslocamento"
    ]
  },
  "124": {
    "position": "MD",
    "name": "Meia aberto",
    "familiarity": "++",
    "availableFocuses": [
      "Apoio",
      "Defesa",
      "Armação"
    ]
  },
  "125": {
    "position": "MD",
    "name": "Armador aberto",
    "familiarity": "++",
    "availableFocuses": [
      "Armação",
      "Ataque"
    ]
  },
  "126": {
    "position": "MD",
    "name": "Corta pra dentro",
    "familiarity": "++",
    "availableFocuses": [
      "Equilibrado",
      "Ataque"
    ]
  },
  "127": {
    "position": "ME",
    "name": "Ala",
    "familiarity": "++",
    "availableFocuses": [
      "Equilibrado",
      "Ataque"
    ]
  },
  "128": {
    "position": "ME",
    "name": "Meia aberto",
    "familiarity": "++",
    "availableFocuses": [
      "Apoio",
      "Defesa",
      "Armação"
    ]
  },
  "129": {
    "position": "ME",
    "name": "Armador aberto",
    "familiarity": "++",
    "availableFocuses": [
      "Armação",
      "Ataque"
    ]
  },
  "130": {
    "position": "ME",
    "name": "Corta pra dentro",
    "familiarity": "++",
    "availableFocuses": [
      "Equilibrado",
      "Ataque"
    ]
  },
  "131": {
    "position": "MEI",
    "name": "Armador",
    "familiarity": "++",
    "availableFocuses": [
      "Armação",
      "Equilibrado",
      "Deslocamento"
    ]
  },
  "132": {
    "position": "MEI",
    "name": "Atacante sombra",
    "familiarity": "++",
    "availableFocuses": ["Ataque"],
    "focusEvidence": "NATIVE_ENUM_LOCALIZATION_CORROBORATED"
  },
  "134": {
    "position": "MEI",
    "name": "Camisa 10 clássico",
    "familiarity": "++",
    "availableFocuses": [
      "Ataque",
      "Com abertura",
      "Versátil"
    ]
  },
  "135": {
    "position": "PD",
    "name": "Ala",
    "familiarity": "++",
    "availableFocuses": [
      "Equilibrado",
      "Ataque",
      "Versátil"
    ]
  },
  "136": {
    "position": "PD",
    "name": "Corta pra dentro",
    "familiarity": "++",
    "availableFocuses": [
      "Ataque",
      "Equilibrado",
      "Deslocamento"
    ]
  },
  "137": {
    "position": "PD",
    "name": "Armador aberto",
    "familiarity": "++",
    "availableFocuses": [
      "Armação",
      "Ataque"
    ]
  },
  "138": {
    "position": "PE",
    "name": "Ala",
    "familiarity": "++",
    "availableFocuses": [
      "Equilibrado",
      "Ataque",
      "Versátil"
    ]
  },
  "139": {
    "position": "PE",
    "name": "Corta pra dentro",
    "familiarity": "++",
    "availableFocuses": [
      "Ataque",
      "Equilibrado",
      "Deslocamento"
    ]
  },
  "140": {
    "position": "PE",
    "name": "Armador aberto",
    "familiarity": "++",
    "availableFocuses": [
      "Armação",
      "Ataque"
    ]
  },
  "141": {
    "position": "ATA",
    "name": "Centroavante",
    "familiarity": "++",
    "availableFocuses": ["Ataque","Apoio","Versátil"],
    "focusEvidence": "NATIVE_ENUM_LOCALIZATION_CORROBORATED"
  },
  "142": {
    "position": "ATA",
    "name": "Oportunista",
    "familiarity": "++",
    "availableFocuses": [
      "Ataque",
      "Apoio",
      "Versátil"
    ]
  },
  "143": {
    "position": "ATA",
    "name": "Falso 9",
    "familiarity": "++",
    "availableFocuses": [
      "Armação",
      "Ataque"
    ]
  },
  "144": {
    "position": "ATA",
    "name": "Pivô",
    "familiarity": "++",
    "availableFocuses": [
      "Ataque",
      "Equilibrado",
      "Com abertura"
    ]
  },
  "145": {
    "position": "GOL",
    "name": "Goleiro-linha",
    "familiarity": "++",
    "availableFocuses": [
      "Armação"
    ]
  },
  "146": {
    "position": "LD",
    "name": "Ala invertido",
    "familiarity": "++",
    "availableFocuses": [
      "Armação",
      "Ataque"
    ]
  },
  "147": {
    "position": "LE",
    "name": "Ala invertido",
    "familiarity": "++",
    "availableFocuses": [
      "Armação",
      "Ataque"
    ]
  },
  "148": {
    "position": "ZAG",
    "name": "Zagueiro aberto",
    "familiarity": "++",
    "availableFocuses": [
      "Defesa",
      "Combatividade",
      "Apoio"
    ]
  },
  "149": {
    "position": "VOL",
    "name": "Volante oportunista",
    "familiarity": "++",
    "availableFocuses": [
      "Equilibrado"
    ]
  }
}

export const FC_IQ_FILTER_LEVELS = ['normal', 'plus', 'plusplus'] as const
export type FcIqFilterLevel = (typeof FC_IQ_FILTER_LEVELS)[number]

export function fcIqMatchingCodes(code: number, level?: FcIqFilterLevel): number[] {
  const selected = FC_IQ_CODES[code]
  if (!selected) return []
  if (!level) return [code]
  return Object.entries(FC_IQ_CODES).flatMap(([id, role]) =>
    role.position === selected.position && role.name === selected.name &&
    (level !== 'plusplus' || role.familiarity === '++') ? [Number(id)] : [])
}

export function decodeFcIq(codes: readonly number[]) {
  if (!Array.isArray(codes) || codes.length > 9 || codes.some(c => !Number.isSafeInteger(c) || !((c>=0&&c<=49)||(c>=101&&c<=149)))) throw Error('FC_IQ_RAW_CODES_INVALID')
  const unique = [...new Set(codes.filter(c => c !== 0))]
  return { roles: unique.flatMap(code => FC_IQ_CODES[code] ? [{ code, ...FC_IQ_CODES[code], assignedFocus: null, evidence: 'USER_TRANSCRIBED_VISUAL' as const, rosterVersion: '1199' as const }] : []),
    unresolved: unique.filter(code => !FC_IQ_CODES[code]) }
}
