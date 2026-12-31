import { locale as routeLocale } from "next/root-params"
import { t, localizedHref } from "../../../../lib/i18n"
import { parseLocale } from "../../../../lib/i18n/config"
import { PageTrail } from '../../../components/PageNavigation'

export default async function PlayerNotFound() {
  const locale = parseLocale(await routeLocale())
  return (
    <main className="playerPage">
      <PageTrail items={[{label:t(locale,'Jogadores'),href:localizedHref(locale,'/jogadores')},{label:t(locale,'Jogador não encontrado')}]} fallbackHref={localizedHref(locale,'/jogadores')} />
      <div className="playersEmpty">
        <h1>{t(locale, "Jogador não encontrado")}</h1>
        <p>{t(locale, "Este jogador não está disponível no catálogo FutScout.")}</p>
      </div>
    </main>
  )
}
