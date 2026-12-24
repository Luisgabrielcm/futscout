import FcIqRoleLinks from "./FcIqRoleLinks"
import { englishFcIqFocus } from "../../lib/i18n/fcIq"
import { profilePositionFamily } from "../../lib/profileRating"
import { displayPosition } from "../../lib/i18n/presentation"
import type { FcIqRole, FcIqView } from "../../lib/fcIq"

export default function PlayerFcIq({ view, roles = [], locale = "pt", context = "GAME" }: {
  view?: FcIqView
  roles?: readonly FcIqRole[]
  locale?: "pt" | "en"
  context?: "GAME" | "REAL"
}) {
  const displayedRoles = view ? view.status === "SPECIALIZED" ? view.roles : [] : roles

  return <section className="profileSection gameRoles">
    <h2>{locale === "pt" ? "Funções" : "Roles"}</h2>
    {displayedRoles.length > 0 && <ul className="gameRoleList">
      {displayedRoles.map(role => <li key={role.code}>
        <span className="playerHeaderPosition" data-position-family={profilePositionFamily(role.position)}>{displayPosition(role.position, locale)}</span>
        <span aria-hidden="true">·</span>
        <FcIqRoleLinks locale={locale} role={role} context={context} showSeparator />
        <small className="gameRoleFocuses">{role.availableFocuses?.length
          ? <>{locale === 'pt' ? 'Focos disponíveis: ' : 'Available focuses: '}{role.availableFocuses.map(focus => locale === 'en' ? englishFcIqFocus(focus) : focus).join(' · ')}</>
          : (locale === 'pt' ? 'Focos disponíveis ainda não confirmados.' : 'Available focuses are not yet confirmed.')}</small>
      </li>)}
    </ul>}
  </section>
}
