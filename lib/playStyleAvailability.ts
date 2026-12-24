export type PlayStyleAvailability = { status: 'NONE_CONFIRMED' | 'NONE_INFERRED' | 'UNKNOWN'; basis?: 'ZERO_FLAGS_1199' | 'ZERO_FLAGS_SELECTED' | 'USER_CONFIRMED_VISUAL' | 'VISUAL_PATTERN_1199'; rosterVersion?: string; unresolvedNativeFlags?: boolean }
export function playStylePresentation(hasIdentifiedStyles: boolean, availability?: PlayStyleAvailability, locale: 'pt' | 'en' = 'pt') {
  if (hasIdentifiedStyles && availability?.unresolvedNativeFlags) return { status: 'IDENTIFIED' as const, text: locale === 'pt' ? 'PlayStyles identificados. Há códigos nativos ainda sem interpretação confirmada.' : 'Identified PlayStyles. Some native codes remain unverified.' }
  if (hasIdentifiedStyles) return { status: 'IDENTIFIED' as const, text: locale === 'pt' ? 'PlayStyles identificados' : 'Identified PlayStyles' }
  if (availability?.basis === 'ZERO_FLAGS_SELECTED') return { status: 'NONE_CONFIRMED' as const, text: locale === 'pt'
    ? `Sem PlayStyles registrados no elenco ${availability.rosterVersion}.` : `No PlayStyles recorded in roster ${availability.rosterVersion}.` }
  if (availability?.status === 'NONE_INFERRED' && availability.basis === 'VISUAL_PATTERN_1199') return { status: 'NONE_INFERRED' as const, text: locale === 'pt' ? 'Sem PlayStyles públicos identificados no elenco FC27 1199 — ausência inferida por combinação de flags validada visualmente; jogador não conferido individualmente.' : 'No public PlayStyles identified in FC27 roster 1199 — absence inferred from a visually validated flag combination; player not individually checked.' }
  if (availability?.status === 'NONE_CONFIRMED') return { status: 'NONE_CONFIRMED' as const, text: availability.basis === 'USER_CONFIRMED_VISUAL'
    ? locale === 'pt' ? 'Sem PlayStyles — ausência visual confirmada pelo usuário no FC27.' : 'No PlayStyles — visual absence confirmed by the user in FC27.'
    : locale === 'pt' ? 'Sem PlayStyles registrados no elenco FC27 1199 — flags públicas zeradas validadas.' : 'No PlayStyles recorded in FC27 roster 1199 — validated zero public flags.' }
  return { status: 'UNKNOWN' as const, text: locale === 'pt' ? 'PlayStyles ainda não confirmados. Informação desconhecida não significa ausência de PlayStyles.' : 'PlayStyles not yet confirmed. Unknown information does not mean no PlayStyles.' }
}
