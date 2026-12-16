import type { Player } from '../../types/player'

export default function EaAvailability({ availability, locale }: { availability?: Player['eaAvailability']; locale: 'pt' | 'en' }) {
  if (!availability || availability.available) return null
  const edition = availability.edition.replace(/^FC(\d{2})$/, 'FC $1')
  return <p className="nativeProfileSource">{locale === 'pt'
    ? `Não está mais no EA ${edition}. Último elenco registrado ${availability.version}.`
    : `No longer available in EA ${edition}. Last recorded roster ${availability.version}.`}</p>
}
