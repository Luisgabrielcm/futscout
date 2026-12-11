import { englishFcIqRole } from "../../lib/i18n/fcIq"
import { profilePositionFamily } from "../../lib/profileRating"
import { displayPosition } from "../../lib/i18n/presentation"
import type { FcIqRole, FcIqView } from "../../lib/fcIq"

export default function PlayerFcIq({ view, roles = [], locale = "pt" }: {
  view?: FcIqView
  roles?: readonly FcIqRole[]
  locale?: "pt" | "en"
}) {
  const displayedRoles = view ? view.status === "SPECIALIZED" ? view.roles : [] : roles

  return <section className="profileSection gameRoles">
    <h2>{locale === "pt" ? "Funções" : "Roles"}</h2>
    {displayedRoles.length > 0 && <ul className="gameRoleList">
      {displayedRoles.map(role => <li key={role.code}>
        <span className="playerHeaderPosition" data-position-family={profilePositionFamily(role.position)}>{displayPosition(role.position, locale)}</span>
        <span aria-hidden="true">·</span>
        <span>{locale === "en" ? englishFcIqRole(role.name, role.position) : role.name}</span>
        <span aria-hidden="true">·</span>
        <strong className="gameRoleFamiliarity">{role.familiarity}</strong>
      </li>)}
    </ul>}
  </section>
}
