import type { Locale } from "../../lib/i18n"
import type { Player } from "../../types/player"
import { bodyType1199 } from "../../lib/bodyTypes1199"
import { accelerate1199 } from "../../lib/accelerate1199"

export default function PlayerGameProfileProvenance({ locale, player }: { locale: Locale; player: Player }) {
  const native = player.nativeGameProfile
  const body = bodyType1199(native, locale)
  const acceleration = accelerate1199(native)
  const playStyleSnapshot = player.playStyles?.find(style => style.sourceSnapshot)?.sourceSnapshot
  const role = player.fcIq?.roles[0]
  const pt = locale === "pt"

  return <section className="playerEconomicEvidence">
    <h2>{pt ? "Dados do jogo" : "Game data"}</h2>
    <ul>
      {native && <li>EA SPORTS FC · {pt ? "Elenco" : "Roster"} {native.rosterVersion ?? "1199"}</li>}
      {player.eaAvailability && !player.eaAvailability.available && <li>
        {pt ? "Último elenco registrado" : "Last recorded roster"} · {player.eaAvailability.version}
      </li>}
      {body?.provenance === "EXTERNAL_PROVISIONAL" && <li>
        {pt ? "Tipo físico · Classificação externa provisória. Código nativo" : "Body type · Provisional external classification. Native code"} {body.code} · {pt ? "Confiança" : "Confidence"}: {body.confidence === "LOW" ? (pt ? "baixa" : "low") : (pt ? "moderada" : "moderate")}.
        {" "}{pt ? "Divergências entre fontes e versões" : "Differences between sources and versions"}.
        <ul>{body.sources.map(url => <li key={url}><a href={url}>{new URL(url).hostname}</a></li>)}</ul>
      </li>}
      {acceleration && <li>AcceleRATE · {pt ? "Cálculo FutScout" : "FutScout calculation"}.
        {acceleration.goalkeeper && (pt ? " Aplicabilidade aos goleiros no modo Career não confirmada." : " Applicability to goalkeepers in Career Mode is unconfirmed.")}</li>}
      {playStyleSnapshot && <li>PlayStyles · {pt ? "Elenco FC27 1199; data não comprovada." : "FC27 roster 1199; date unverified."}</li>}
      {role && <li>FC IQ · {role.rosterVersion} · {role.evidence === "NATIVE_ROSTER_CODE"
        ? (pt ? "Códigos do elenco" : "Roster codes")
        : (pt ? "Transcrição visual" : "Visual transcription")}.
        {pt ? " A lista mostra as opções de foco da função." : " The list shows the role's focus options."}</li>}
    </ul>
  </section>
}
