// Official AUF media kit. Limited to the owner's private visual review, not a broad trademark licence.
export function editorialLeaguePreview(leagueId?: string | null, hasReference = false,
  env: Readonly<Record<string,string | undefined>> = process.env): string | undefined {
  return !hasReference && leagueId === 'bccb7d42-853a-429e-befc-c6eaa668167f' &&
    env.VERCEL_ENV === 'preview' && env.FUTSCOUT_AUF_EDITORIAL_PREVIEW === '1' && env.BRAND_ASSET_PUBLICATION_ENABLED === 'true'
    ? '/brand-assets/auf/liga-auf-white.png' : undefined
}
