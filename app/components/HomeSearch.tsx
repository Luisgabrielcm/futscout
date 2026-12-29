import Link from "next/link"
import { t, type LocaleProps } from "../../lib/i18n"
import GlobalSearchForm from './GlobalSearchForm'
import SmartSearchInput from './SmartSearchInput'
import { HOME_SHORTCUTS } from '../../lib/homeDiscovery'
import { homeText } from '../../lib/i18n/home'
import { relatedPlayersHref } from '../../lib/connectedNavigation'

export default function HomeSearch({ locale = "pt" }: LocaleProps = {}) {
  return (
    <>
      <GlobalSearchForm locale={locale}>
        <SmartSearchInput locale={locale} context="GAME" purpose="global"
          name="search"
          maxLength={200}
          enterKeyHint="search"
          aria-label={t(locale, "Pesquisar jogador, clube ou nacionalidade")}
          placeholder={t(locale, "Pesquise jogador, clube ou nacionalidade...")}
        />
        <button type="submit" className="uiButton uiButtonPrimary">
          {t(locale, "Buscar")}
        </button>
      </GlobalSearchForm>
      <nav className="homeDiscoveryShortcuts" aria-label={homeText(locale,'shortcuts')}>
        {HOME_SHORTCUTS.map(({label,filters}) => (
          <Link key={label} href={relatedPlayersHref(locale,filters)} prefetch={false}>
            {homeText(locale,label)}
          </Link>
        ))}
      </nav>
    </>
  )
}
