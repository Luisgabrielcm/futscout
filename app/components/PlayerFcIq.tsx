import type { FcIqRole } from '../../lib/fcIq'
export default function PlayerFcIq({ roles, unresolved = 0, locale = 'pt' }: { roles?: readonly FcIqRole[]; unresolved?: number; locale?: 'pt' | 'en' }) {
  if (!roles) return null
  return <section className="profileSection"><h2>FC IQ · Game</h2>
    {roles.map(role => <div key={role.code}><p>{role.position} · <strong>{role.name} {role.familiarity}</strong></p>{role.availableFocuses && <small>{locale === 'pt' ? 'Focos disponíveis: ' : 'Available focuses: '}{role.availableFocuses.join(' · ')}. {locale === 'pt' ? 'Foco atribuído: não informado.' : 'Assigned focus: unspecified.'}</small>}</div>)}
    {!roles.length && <p>{locale === 'pt' ? 'Nenhuma função individual interpretada nesta fonte.' : 'No individual role decoded in this source.'}</p>}
    {!!unresolved && <p>{locale === 'pt' ? `${unresolved} códigos ainda sem interpretação. Isso não significa ausência de funções.` : `${unresolved} codes remain unresolved. This does not mean no roles.`}</p>}
    <small>{locale === 'pt' ? 'FC27 · elenco 1199 · interpretação apoiada em transcrição visual do usuário. Função não é posição principal nem foco tático.' : 'FC27 · roster 1199 · interpretation supported by user-transcribed visual evidence. Role is not primary position or tactical focus.'}</small>
  </section>
}
