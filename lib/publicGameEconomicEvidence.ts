/** Read-only extraction of the exact published Game header; never evaluates page scripts. */
export type PublicGameIdentity = Readonly<{ playerId: string; eaId: string; slug: string; name: string; deploymentId: string }>
export type PublicGameCell = Readonly<{ label: string; value: string; html: string }>
export function publicHtmlText(html: string): string {
  return html.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, '').replace(/&(?:#(x[\da-f]+|\d+)|amp|quot|apos|nbsp|lt|gt);/gi, (entity, numeric: string | undefined) => {
    if (numeric) return String.fromCodePoint(numeric[0].toLowerCase() === 'x' ? parseInt(numeric.slice(1), 16) : Number(numeric))
    return ({ '&amp;': '&', '&quot;': '"', '&apos;': "'", '&nbsp;': '\u00a0', '&lt;': '<', '&gt;': '>' } as Record<string, string>)[entity.toLowerCase()] ?? entity
  }).trim()
}
export function extractPublicGameEconomics(html: string, identity: PublicGameIdentity, locale: 'pt' | 'en') {
  if (!identity.playerId || !/^[1-9]\d*$/.test(identity.eaId) || !identity.slug || !identity.name) throw Error('IDENTITY_BINDING_INVALID')
  if (html.match(/<html\b[^>]*data-dpl-id="([^"]+)"/)?.[1] !== identity.deploymentId) throw Error('PUBLIC_DEPLOYMENT_CHANGED')
  const url = `https://futscout.vercel.app/${locale}/jogadores/${identity.slug}`
  const canonical = [...html.matchAll(/<link\b[^>]*rel="canonical"[^>]*href="([^"]+)"[^>]*>/g)].map(m => publicHtmlText(m[1]))
  if (canonical.length !== 1 || canonical[0] !== url) throw Error('CANONICAL_IDENTITY_MISMATCH')
  const headers = [...html.matchAll(/<section\b[^>]*class="playerHeader gameProfileHeader"[\s\S]*?<\/section>/g)]
  if (headers.length !== 1) throw Error('GAME_ECONOMIC_HEADER_UNAVAILABLE')
  const header = headers[0][0]
  const names = [...header.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)]
  if (names.length !== 1 || publicHtmlText(names[0][1]) !== identity.name) throw Error('CANONICAL_PLAYER_CHANGED')
  const cells: PublicGameCell[] = [...header.matchAll(/<dt\b[^>]*>([\s\S]*?)<\/dt>\s*<dd\b([^>]*)>([\s\S]*?)<\/dd>/g)].map(m => {
    if (/\bhidden\b|aria-hidden="true"|display\s*:\s*none/i.test(m[2] + m[3])) throw Error('AMBIGUOUS_HIDDEN_ECONOMIC_VALUE')
    return { label: publicHtmlText(m[1]), value: publicHtmlText(m[3]), html: m[0] }
  })
  if (!cells.length || new Set(cells.map(c => c.label)).size !== cells.length) throw Error('ECONOMIC_FIELDS_AMBIGUOUS')
  return { canonical: url, cells, header, identityMethod: 'UNIQUE_DATABASE_EA_ID_TO_EXACT_PUBLIC_CANONICAL_URL' as const }
}
