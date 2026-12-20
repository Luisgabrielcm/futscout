import Link from "next/link"
import type { ReactNode } from "react"
import { localizedHref, type Locale } from "../../lib/i18n"

export function economicSourcesRequested(value: string | string[] | undefined) {
  return value === "sources"
}

function profileUrl(locale: Locale, slug: string, catalogContext?: string, real = false, sources = false) {
  const query = new URLSearchParams()
  if (catalogContext) query.set("catalog", catalogContext)
  if (sources) query.set("economy", "sources")
  const suffix = query.size ? "?" + query.toString() : ""
  return localizedHref(locale, `/jogadores/${encodeURIComponent(slug)}${real ? "/vida-real" : ""}${suffix}`)
}

export function PlayerSourcesFooter({ locale, slug, catalogContext, real }: {
  locale: Locale; slug: string; catalogContext?: string; real?: boolean
}) {
  return <footer className="playerSourcesFooter">
    <Link href={profileUrl(locale, slug, catalogContext, real, true)} prefetch={false}>
      {locale === "pt" ? "Proveniência dos dados" : "Data provenance"}
    </Link>
  </footer>
}

export default function PlayerEconomicSources({ locale, slug, name, catalogContext, real, children }: {
  locale: Locale; slug: string; name: string; catalogContext?: string; real?: boolean; children: ReactNode
}) {
  return <main className="playerPage">
    <Link className="backButton" href={profileUrl(locale, slug, catalogContext, real)}>
      {locale === "pt" ? "Voltar ao perfil" : "Back to profile"}
    </Link>
    <section className="profileSection playerEconomicSources">
      <h1>{locale === "pt" ? "Proveniência dos dados" : "Data provenance"}</h1>
      <p>{name} · {real ? (locale === "pt" ? "Vida Real" : "Real Life") : "EA SPORTS FC"}</p>
      {children}
    </section>
  </main>
}

export function PortraitProvenance({ locale, portrait }: {
  locale: Locale; portrait?: { author: string; sourceUrl: string; licenseUrl: string; license: string } | null
}) {
  return portrait ? <p>
    {locale === "pt" ? "Foto" : "Photo"} · {portrait.author} · <a href={portrait.sourceUrl}>{locale === "pt" ? "Fonte" : "Source"}</a> · <a href={portrait.licenseUrl}>{portrait.license}</a>
  </p> : null
}
