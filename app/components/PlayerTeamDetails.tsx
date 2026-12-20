import Link from "next/link"
import type { ReactNode } from "react"
import type { Locale } from "../../lib/i18n"
import { nationalityHref } from "../../lib/connectedNavigation"
import { footballConfederation } from "../../lib/footballConfederations"
import { getCountryFlag } from "../../lib/countryFlags"
import CountryFlag from "./CountryFlag"

export type TeamField = { value: ReactNode; source?: string }
type NationalTeam = {
  id: string
  name: string
  shirt?: TeamField
  position?: TeamField
  evidence?: string
  evidenceUrl?: string
  verifiedCode?: "CG"
}

export function TeamIdentity({ href, children }: { href?: string | null; children: ReactNode }) {
  return href ? <Link className="gameTeamIdentity" href={href} prefetch={false}>{children}</Link>
    : <div className="gameTeamIdentity">{children}</div>
}

export function TeamFields({ locale, shirt, position }: { locale: Locale; shirt?: TeamField; position?: TeamField }) {
  return <dl className="gameTeamFields teamPairedFields">
    {([[locale === "pt" ? "Camisa" : "Shirt", shirt], [locale === "pt" ? "Posição" : "Position", position]] as const).map(([label, field]) =>
      <div key={label}>
        <dt>{label}</dt>
        <dd>{field?.value ?? "—"}{field?.source && <small className="teamFieldSource">{field.source}</small>}</dd>
      </div>)}
  </dl>
}

export function TeamCompetition({ label, children }: { label: string; children?: ReactNode }) {
  return <div className="gameTeamCompetition"><span>{label}</span><div className="teamCompetitionValue">{children ?? "—"}</div></div>
}

export function PlayerNationalContext({ locale, nationality, teams, game = false }: {
  locale: Locale; nationality: string | null | undefined; teams: readonly NationalTeam[]; game?: boolean
}) {
  const pt = locale === "pt"
  const label = pt ? "Confederação" : "Confederation"
  const nationalityCode = getCountryFlag(nationality)?.code
  const nationalityIsRepresented = !!nationalityCode && teams.some(team => getCountryFlag(team.verifiedCode ?? team.name)?.code === nationalityCode)
  const country = (name: string | null | undefined, code?: "CG") => name
    ? <TeamIdentity href={nationalityHref(locale, name)}><CountryFlag locale={locale} country={name} game={game} verifiedCode={code} /></TeamIdentity>
    : <strong>—</strong>
  return <div className="teamRepresentations">
    <h3>{teams.length ? (pt ? "Seleção" : "National team") : (pt ? "Nacionalidade" : "Nationality")}</h3>
    {teams.map(team => <div className="teamRepresentation" key={team.id}>
      {country(team.name, team.verifiedCode)}
      {team.evidence && <small className="teamFieldSource">{team.evidenceUrl ? <a href={team.evidenceUrl}>{team.evidence}</a> : team.evidence}</small>}
      <TeamFields locale={locale} shirt={team.shirt} position={team.position} />
      <TeamCompetition label={label}>{footballConfederation(team.verifiedCode ?? team.name)}</TeamCompetition>
    </div>)}
    {!nationalityIsRepresented && (!teams.length || nationality) && <div className="teamRepresentation">
      {!!teams.length && <h4>{pt ? "Nacionalidade" : "Nationality"}</h4>}
      {country(nationality)}
      <TeamCompetition label={label}>{footballConfederation(nationality)}</TeamCompetition>
    </div>}
  </div>
}
