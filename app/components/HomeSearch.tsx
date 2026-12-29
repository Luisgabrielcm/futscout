import Form from "next/form"
import Link from "next/link"
import { t, localizedHref, type LocaleProps } from "../../lib/i18n"
import { HOME_SHORTCUTS } from '../../lib/homeDiscovery'
import { homeText } from '../../lib/i18n/home'
import { relatedPlayersHref } from '../../lib/connectedNavigation'

export default function HomeSearch({ locale = "pt" }: LocaleProps = {}) {
  return (
    <>
      <Form action={localizedHref(locale, "/jogadores")} prefetch={false}
        className="searchBox" role="search" aria-label={t(locale, "Pesquisar jogador, clube ou nacionalidade")}>
        <input type="hidden" name="membershipContext" value="GAME" />
        <input
          type="search"
          name="search"
          maxLength={200}
          enterKeyHint="search"
          aria-label={t(locale, "Pesquisar jogador, clube ou nacionalidade")}
          placeholder={t(locale, "Pesquise jogador, clube ou nacionalidade...")}
        />
        <button type="submit" className="uiButton uiButtonPrimary">
          {t(locale, "Buscar")}
        </button>
      </Form>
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
