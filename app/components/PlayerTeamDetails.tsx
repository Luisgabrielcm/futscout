import Link from "next/link"
import type { ReactNode } from "react"
import type { Locale } from "../../lib/i18n"
import { nationalTeamHref } from "../../lib/connectedNavigation"
import { footballConfederation } from "../../lib/footballConfederations"
import CountryFlag from "./CountryFlag"

export type TeamField = { value: ReactNode; source?: string; positionFamily?: string }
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
        <dd>{field?.positionFamily ? <span className="positionText" data-position-family={field.positionFamily}>{field.value}</span> : field?.value ?? "—"}</dd>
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
  const context = game ? "GAME" : "REAL"
  const country = (name: string | null | undefined, team?: NationalTeam) => name
    ? <span className="gameTeamIdentity"><CountryFlag locale={locale} country={name} game={game} verifiedCode={team?.verifiedCode}
        navigation={context} /></span>
    : <strong>—</strong>
  return <div className="teamRepresentations">
    <h3>{pt ? "Nacionalidade" : "Nationality"}</h3>
    <div className="teamRepresentation">
      {country(nationality)}
      <TeamCompetition label={label}>{footballConfederation(nationality)}</TeamCompetition>
    </div>
    {teams.map(team => <div className="teamRepresentation" key={team.id}>
      <h4>{pt ? "Seleção" : "National team"}</h4>
      {country(team.name, team)}
      <div><TeamIdentity href={nationalTeamHref(locale, team.name, context, team.id, team.verifiedCode)}>
        {pt ? "Ver seleção" : "View national team"} ↗
      </TeamIdentity></div>
      <TeamFields locale={locale} shirt={team.shirt} position={team.position} />
      <TeamCompetition label={label}>{footballConfederation(team.verifiedCode ?? team.name)}</TeamCompetition>
    </div>)}
  </div>
}
