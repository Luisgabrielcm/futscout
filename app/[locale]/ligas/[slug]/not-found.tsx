import { locale as routeLocale } from "next/root-params"
import { t, localizedHref } from "../../../../lib/i18n"
import { parseLocale } from "../../../../lib/i18n/config"
import { PageTrail } from '../../../components/PageNavigation'

export default async function NotFound() {
  const locale = parseLocale(await routeLocale())
  return <main className="playersPage"><div className="playersEmpty">
    <h1>{t(locale, "Liga não encontrada")}</h1>
    <p>{t(locale, "Este endereço não corresponde a um registro disponível no FutScout.")}</p>
    <PageTrail items={[{label:t(locale,'Ligas'),href:localizedHref(locale,'/ligas')},{label:t(locale,'Liga não encontrada')}]} fallbackHref={localizedHref(locale,'/ligas')} />
  </div></main>
}
