'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import type { TrackingDashboard } from '../../../services/eaRosterTrackingStore'

type Report = { tracking: TrackingDashboard | null; detection: {checkedAt:string;pendingReview?:number;signals:{source:string;edition:string;status:string}[]} | null; operationalError?:{code:string;at:string}|null }
const labels: Record<string,string>={ADDED:'Adicionados',REMOVED:'Removidos do snapshot',RETURNED:'Retornados',UPDATED:'Modificados',UNCHANGED:'Sem alterações',CONFLICT:'Conflitos'}
export default function EaUpdatesPanel() {
  const [report,setReport]=useState<Report|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(false)
  const refresh=useCallback(async()=>{setLoading(true);setError('');try{const r=await fetch('/admin/api/ea-updates',{cache:'no-store'});if(!r.ok){setReport(null);setError(r.status===401?'Entre na administração para consultar o acompanhamento.':'O worker local ou seu acesso ainda não está configurado.');return;}setReport(await r.json() as Report)}catch{setError('Não foi possível consultar o acompanhamento.')}finally{setLoading(false)}},[])
  useEffect(()=>{const timer=setTimeout(()=>void refresh(),0);return()=>clearTimeout(timer)},[refresh])
  const t=report?.tracking
  return <main style={{maxWidth:1100,margin:'0 auto',padding:24}}>
    <Link href="/admin">Voltar à administração</Link><h1>Acompanhamento EA FC</h1>
    <p>Prioridade: atletas reais masculinos da edição atual. Futebol feminino adiado com arquivos preservados. Sincronização automática de escrita desativada.</p>
    <button onClick={()=>void refresh()} disabled={loading}>{loading?'Consultando…':'Atualizar acompanhamento'}</button>
    {error&&<p role="alert">{error}</p>}
    {report?.operationalError&&<p role="alert">Última falha operacional registrada: {report.operationalError.code} ({report.operationalError.at}). Registro histórico; confira a data antes de retomar.</p>}
    {t&&<>
      <h2>{t.edition} — {t.rosterVersion??'Versão do elenco não comprovada'}</h2>
      <dl><dt>Última alteração detectada</dt><dd>{t.lastDetectedAt}</dd><dt>Data da atualização da fonte</dt><dd>{t.updatedAt??'Não comprovada'}</dd>
        <dt>Última sincronização concluída</dt><dd>{t.lastSyncAt??'Nenhuma escrita ativada'}</dd><dt>Estado</dt><dd>{t.status}</dd>
        <dt>População do snapshot ({t.kind})</dt><dd>{t.players.toLocaleString('pt-BR')} jogadores</dd><dt>Escopo de disponibilidade</dt><dd>{t.availabilityScope}</dd></dl>
      <div style={{overflowX:'auto'}}><table><thead><tr><th>Alteração</th><th>Jogadores</th></tr></thead><tbody>{Object.entries(t.counts).map(([k,v])=><tr key={k}><td>{labels[k]??k}</td><td>{v}</td></tr>)}</tbody></table></div>
      {t.coverage&&<p>Correspondência no catálogo local: {t.coverage.matchedCatalogue} / {t.coverage.sourcePlayers}. A preparar inclusão: {t.coverage.missingCatalogue}. Não representa cadastro ou publicação concluídos.</p>}
      {t.priorityPopulation?<><p>População prioritária v2: {t.priorityPopulation.registered} cadastrados / {t.priorityPopulation.eligible} masculinos reais ativos conforme evidências do elenco. Novos elegíveis ainda ausentes: {t.priorityPopulation.newEligible}; fora da prioridade ou em revisão: {t.priorityPopulation.outsidePriority}; femininas adiadas: {t.priorityPopulation.womenDeferred}.</p><ul>{Object.entries(t.priorityPopulation.byCategory).map(([kind,n])=><li key={kind}>{kind}: {n}</li>)}</ul></>:t.maleCoverage&&<p>Contagem histórica de identidade, não denominador validado de atletas ativos: {t.maleCoverage.corroboratedReal}. Aguarda classificação de população v2.</p>}
      <h3>Alterações por campo</h3>{Object.keys(t.changedFields).length?<ul>{Object.entries(t.changedFields).map(([field,n])=><li key={field}>{field}: {n}</li>)}</ul>:<p>Nenhuma alteração de valor observada.</p>}
      <h3>Conflitos</h3>{t.conflicts.length?<ul>{t.conflicts.map(r=><li key={r.eaId}>EA {r.eaId}: {r.reason}</li>)}</ul>:<p>Nenhum conflito neste snapshot.</p>}
    </>}
    {report&&!t&&<p>Nenhum snapshot comparado. O worker pode detectar arquivos antes de receber um export completo do leitor.</p>}
    {report?.detection&&<section><h2>Sinais de detecção</h2><p>Última consulta: {report.detection.checkedAt}. Hashes aguardando conferência: {report.detection.pendingReview??0}.</p><ul>{report.detection.signals.map((r,i)=><li key={r.source+String(i)}>{r.edition} / {r.source}: {r.status}</li>)}</ul></section>}
  </main>
}
