import { englishFcIqFocus, englishFcIqRole } from "../../lib/i18n/fcIq"
import { profilePositionFamily } from "../../lib/profileRating"
import { displayPosition } from "../../lib/i18n/presentation"
import { fcIqStatusText, type FcIqRole, type FcIqView } from '../../lib/fcIq'
export default function PlayerFcIq({ view, roles, unresolved = 0, locale = 'pt' }: { view?: FcIqView; roles?: readonly FcIqRole[]; unresolved?: number; locale?: 'pt' | 'en' }) {
  roles = view?.roles ?? roles ?? []
  unresolved = view?.unresolved.length ?? unresolved
  const status = view?.status ?? (roles.length ? 'SPECIALIZED' : 'UNAVAILABLE')
  if (status !== 'SPECIALIZED') roles = []
  return <section className="profileSection"><h2>{locale === "pt" ? "Funções" : "Roles"}</h2>
    <p>{fcIqStatusText(status, locale)}</p>
    {roles.map(role => <div key={role.code}><p><span className="playerHeaderPosition" data-position-family={profilePositionFamily(role.position)}>{displayPosition(role.position, locale)}</span> · <strong>{locale === "en" ? englishFcIqRole(role.name, role.position) : role.name} {role.familiarity}</strong></p>{role.availableFocuses && <small>{locale === 'pt' ? 'Focos disponíveis: ' : 'Available focuses: '}{(locale === 'en' ? role.availableFocuses.map(englishFcIqFocus) : role.availableFocuses).join(' · ')}. {locale === 'pt' ? 'Foco atribuído: não informado.' : 'Assigned focus: unspecified.'}</small>}</div>)}
    {!!unresolved && <p>{locale === 'pt' ? `${unresolved} códigos ainda sem interpretação. Isso não significa ausência de funções.` : `${unresolved} codes remain unresolved. This does not mean no roles.`}</p>}
    <small>{locale === 'pt' ? 'FC27 · elenco 1199 · interpretação apoiada em transcrição visual do usuário. Função não é posição principal nem foco tático.' : 'FC27 · roster 1199 · interpretation supported by user-transcribed visual evidence. Role is not primary position or tactical focus.'}</small>
  </section>
}
