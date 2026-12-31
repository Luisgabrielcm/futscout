import { requireLocale } from "../../../lib/i18n/server"
import { localizedMetadata } from "../../../lib/i18n/metadata"
import {clubHistoricalHonoursCredits} from '../../../services/clubHistoricalHonours.server'

type PageProps = { params: Promise<{ locale: string }> }

const dataCredits = [
  { name: "FC Career Manager", url: "https://fccareermanager.app/" },
  { name: "Live Football API", url: "https://www.live-football-api.com/terms" },
  { name: "OpenFootballBase / Wikipedia", url: "https://github.com/florentfougeres/OpenFootballBase-Data", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/" },
  { name: "Tiago Cumetti · Football Transfers Dataset", url: "https://doi.org/10.5281/zenodo.17921143", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/" },
  { name: "minmaxxxer · Transfermarkt Player Market Values", url: "https://huggingface.co/datasets/minmaxxxer/transfermarkt-player-market-values-2026-11", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/" },
  { name: "IndieAPIs / @pitchdata · FotMob / Transfermarkt", url: "https://indieapis.com/apis/global-football-data" },
]

export default async function CreditsPage({ params }: PageProps) {
  const pt = requireLocale((await params).locale) === "pt"
  const historicalCredits=clubHistoricalHonoursCredits()
  return <main className="playerPage">
    <section className="profileSection">
      <h1>{pt ? "Créditos e licenças" : "Credits and licences"}</h1>
      <ul>
        <li><a href="/player-portraits/commons/ATTRIBUTION.json">{pt ? "Fotografias · autores, obras e licenças" : "Photographs · authors, works and licences"}</a></li>
        <li><a href="/ea-fc27/ATTRIBUTION.json">EA SPORTS FC</a> · <a href="/playstyles/ea-fc27/ATTRIBUTION.json">PlayStyles</a></li>
        <li><a href="/brand-assets/league-alternatives/sources.json">{pt ? "Escudos e marcas de competições" : "Crests and competition marks"}</a></li>
        <li><a href="/brand-assets/licenses/authorized-sporting-20261215.txt">FA Thailand / Chinese Taipei</a> · <a href="/brand-assets/licenses/bolivia-league-20261216.txt">FBF / Liga 1XBET.TV</a></li>
        <li><a href="/flags/LICENSE.flag-icons">flag-icons · MIT</a></li>
        {dataCredits.map(credit => <li key={credit.name}>
          <a href={credit.url}>{credit.name}</a>
          {credit.licenseUrl && <> · <a href={credit.licenseUrl}>{credit.license}</a></>}
        </li>)}
      </ul>
      {historicalCredits.length>0&&<><h2>{pt?'Registros históricos de clubes':'Club historical records'}</h2><ul>
        {historicalCredits.map(credit=><li key={credit.url}><a href={credit.url}>{credit.authors} · RSSSF</a></li>)}
      </ul></>}
    </section>
  </main>
}

export async function generateMetadata({ params }: PageProps) {
  const locale = requireLocale((await params).locale)
  return localizedMetadata(locale, "/creditos", locale === "pt" ? "Créditos e licenças" : "Credits and licences")
}
