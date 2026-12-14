import { englishFcIqRole, englishFcIqFocus } from "../../lib/i18n/fcIq"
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
        <small className="gameRoleFocuses">{role.availableFocuses?.length
          ? <>{locale === 'pt' ? 'Focos disponíveis: ' : 'Available focuses: '}{role.availableFocuses.map(focus => locale === 'en' ? englishFcIqFocus(focus) : focus).join(' · ')}</>
          : (locale === 'pt' ? 'Focos disponíveis ainda não confirmados.' : 'Available focuses are not yet confirmed.')}</small>
      </li>)}
    </ul>}
    {displayedRoles.length > 0 && <small className="nativeProfileSource">{locale === 'pt' ? 'Opções da função; não indicam o foco selecionado pelo treinador.' : 'Role options; they do not identify the focus selected by the manager.'}</small>}
  </section>
}
