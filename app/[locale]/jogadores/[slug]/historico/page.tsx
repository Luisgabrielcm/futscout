import { PageTrail } from '../../../../components/PageNavigation'
import { notFound } from "next/navigation"
import { connection } from "next/server"
import { localizedHref } from "../../../../../lib/i18n"
import { requireLocale } from "../../../../../lib/i18n/server"
import { localizedMetadata } from "../../../../../lib/i18n/metadata"
import { readPlayerGameHistory } from "../../../../../services/playerGameHistory.server"
import PlayerExperienceNav from "../../../../components/PlayerExperienceNav"

type HistoryPageProps = { params: Promise<{ slug: string; locale?: string }> }

export default async function HistoryPage({ params }: HistoryPageProps) {
  await connection()
  const { slug, locale: routeLocale } = await params
  const locale = requireLocale(routeLocale ?? "pt")
  const pt = locale === "pt", history = await readPlayerGameHistory(slug)
  if (!history) notFound()
  return <main className="playerPage">
    <PageTrail items={[{label:pt?'Jogadores':'Players',href:localizedHref(locale,'/jogadores')},
      {label:history.name,href:localizedHref(locale,`/jogadores/${encodeURIComponent(slug)}`)},
      {label:pt?'Histórico Game':'Game history'}]} fallbackHref={localizedHref(locale,`/jogadores/${encodeURIComponent(slug)}`)} />
    <h1>{history.name} · {pt ? "Histórico Game" : "Game history"}</h1>
    <PlayerExperienceNav locale={locale} slug={slug} active="history" />
    <section className="profileSection">
      <h2>{pt ? "Snapshots EA SPORTS FC 27" : "EA SPORTS FC 27 snapshots"}</h2>
      <p>{pt ? "Observações do jogo, separadas de transferências e estatísticas da Vida Real. Data de observação não é a data da atualização do elenco." : "Game observations, separate from Real Life transfers and statistics. Observation time is not the roster update date."}</p>
      {history.roster && <p>{pt ? "Último elenco acompanhado" : "Latest tracked roster"}: {history.roster.edition} · {history.roster.version ?? "—"} · {history.roster.kind}</p>}
      {history.rows.length ? history.rows.map((row, index) => <article className="profileSection" key={index}>
        <h3>{row.edition} · {row.version ?? (pt ? "Versão não informada" : "Version unspecified")}</h3>
        <dl className="careerFields">
          <div><dt>{pt ? "Origem" : "Source"}</dt><dd>{row.kind}</dd></div>
          <div><dt>{pt ? "Data da fonte" : "Source date"}</dt><dd>{row.sourceDate ?? (pt ? "Não comprovada" : "Unverified")}</dd></div>
          <div><dt>{pt ? "Observado em" : "Observed at"}</dt><dd><time dateTime={row.observedAt}>{row.observedAt}</time></dd></div>
          <div><dt>OVR EA</dt><dd>{row.overall ?? "—"}</dd></div>
          <div><dt>{pt ? "Posição" : "Position"}</dt><dd>{row.position ?? "—"}</dd></div>
          <div><dt>{pt ? "Disponível neste snapshot" : "Available in this snapshot"}</dt><dd>{row.available === null ? "—" : row.available ? pt ? "Sim" : "Yes" : pt ? "Não" : "No"}</dd></div>
        </dl>
      </article>) : <p>{pt ? "Ainda não há alterações individuais FC27 publicadas para este jogador. O histórico não foi reconstruído a partir dos dados atuais." : "No individual FC27 changes have been published for this player yet. History was not reconstructed from current data."}</p>}
      <p>{pt ? "Exibição limitada aos snapshots recentes persistidos; não representa todo o histórico de edições." : "Limited to recent persisted snapshots; this is not a complete edition history."}</p>
    </section>
  </main>
}

export async function generateMetadata({ params }: HistoryPageProps) {
  const { slug, locale: routeLocale } = await params
  const locale = requireLocale(routeLocale ?? "pt")
  return localizedMetadata(locale, `/jogadores/${encodeURIComponent(slug)}/historico`, locale === "pt" ? "Histórico Game · FutScout" : "Game history · FutScout")
}
