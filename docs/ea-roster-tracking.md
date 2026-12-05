# Acompanhamento versionado EA FC

Implementação local, 04/12/2026. Escritas no catálogo, migrations, cadastro de jogadores e agendamento automático **não ativados**. Prioridade permanente: edição atual; salários históricos são opcionais.

## Arquitetura e reutilização

O pipeline EA existente continua responsável por importação, paginação, normalização e persistência. Esta camada fecha snapshots completos e prepara deltas, sem duplicar o catálogo. Reutiliza `normalizedPlayerSnapshot`, serialização determinística de `eaCatalogSemanticSync`, leitor Career Reader pelos exports já produzidos e publicação durável/atômica de recibos existente.

`lib/eaRosterTracking.ts` compara por ID EA, com âncoras de nascimento/gênero. `services/eaRosterTrackingAdapters.ts` recebe jogadores normalizados ou JSON do leitor existente. `services/eaRosterTrackingStore.ts` mantém snapshots imutáveis, eventos, histórico e checkpoints locais. Não importa Prisma nem o writer do catálogo.

Escopo de comparação: edição + tipo de fonte + plataforma + população + linhagem. FC27 e FC28 nunca são comparados como atualizações do mesmo elenco. Saves de carreiras diferentes nunca são comparados como uma única carreira. Banco estático e Ratings não comprovam disponibilidade jogável; Squads comprova apenas o elenco selecionado, save apenas aquela carreira.

Cada snapshot registra SHA-256 original, hash semântico, versão/data comprovadas ou null, detecção, população esperada, validação do parser e versão anterior no evento. Não inferir data pelo nome do arquivo ou mtime. A quantidade esperada deve vir do cabeçalho/recibo validado ou paginação completa, não ser inventada a partir do tamanho do array.

## Operação local

Copiar e ajustar `scripts/eaRosterTracking.example.json` em configuração privada. Executar com Node e tsx já instalados:

```powershell
node --import tsx scripts/runEaRosterTracking.ts scan C:\caminho\tracking.json
node --import tsx scripts/runEaRosterTracking.ts ingest C:\caminho\tracking.json C:\caminho\manifest.json
node --import tsx scripts/runEaRosterTracking.ts reconcile C:\caminho\tracking.json
```

Manifesto de ingestão: `scope: {edition,kind,platform,population,lineage}`, `exportFile`, `exportSha256`, `sourceFileSha256`, `rosterVersion`, `updatedAt`, `expectedPlayers`, `parserValidated`, `complete`, `parserErrors`, `format` e `catalogueFile` opcional. Caminhos relativos são resolvidos pelo manifesto. Formatos: CAREER_READER_JSON (array bruto já extraído) ou CANONICAL_JSON (array `{eaId,birthDate,gender,fields}`). Catálogo opcional: array `{eaId,playerId,birthDate}` já exportado, sem nova consulta.

Campos canônicos permitidos: name, club, league, position, positions, overall, potential, attributes, playStyles, roles, salary, contract, clause, statistics. Não sintetizar campos ausentes, relações de clube, estatísticas ou semântica de traits. Valores de mercado são rejeitados. O adaptador bruto preserva unidades desconhecidas como null e zeros como UNKNOWN. Unidade econômica deve ser validada pelo fluxo econômico existente antes de qualquer publicação.

Scan: no máximo 32 arquivos, 128 MiB por execução, 64 MiB por arquivo, hash em streaming e detecção de arquivo instável. Não decodifica novamente os saves. Configuração oficial é opcional, desativada por padrão: URL exata autorizada e hash da evidência de procedência, HTTPS EA, sem redirects, uma chamada limitada a 512 KiB e 10 segundos, condicionais HTTP e intervalo mínimo de uma hora. HTTP 429 interrompe essa frente, sem retry. Mudança de metadados não significa aquisição nem snapshot completo. Não há endpoint genérico FC28 presumido. Aquisição pode continuar manual pelo jogo/FMT, separadamente da detecção.

O comando scan pode futuramente ser chamado pelo Agendador do Windows/worker local; nenhum agendamento foi criado. Não executar esses trabalhos na Vercel. Configuração e exports privados não devem ser versionados.

## Integridade, retomada e publicação futura

ADDED, REMOVED, RETURNED, UPDATED, UNCHANGED e CONFLICT são calculados por fonte compatível. Fontes parciais, erros de parser, contagem inconsistente, ordem temporal inválida ou queda superior a 50% em populações de pelo menos 100 jogadores impedem avanço do baseline. Campos ausentes/null não apagam dados conhecidos. Conflitos ficam retidos individualmente. Removidos nunca são excluídos; retornos não criam duplicata.

Checkpoints usam lock exclusivo, marcador pendente e substituição atômica. Falhas deixam evidência reconciliável; reconcile só lê e classifica BEFORE/AFTER/DIVERGENT, sem repetir ingestão ou reparar arquivos. Se houver lock abandonado após interrupção, confirmar processo encerrado e inspecionar recibos antes de qualquer recuperação manual; nunca apagar histórico ou assumir sucesso pelo arquivo existir.

O plano produzido é exclusivamente preparatório (`databaseWriteAllowed=false`). Para ativar: revisar snapshot completo e escopo; reconciliar schema do checkout com o histórico já implantado; projetar metadados nas observações EA/SyncState existentes, utilizando EaRosterReference onde efetivamente disponível; conectar deltas ao writer existente com versão esperada, recibo por transação e leitura independente. Não executar sincronização ampla de legado que possa sobrescrever Club/League compartilhados. Disponibilidade e atributos Game precisam de seleção própria de snapshot; Real confirmado e mercados ficam protegidos. Inclusões exigem aprovação de escopo. Escritas econômicas continuam no writer econômico, com procedência e unidades validadas. Cache só é invalidado após commit confirmado usando a versão transacional e tags existentes. Rollback seleciona o snapshot Game anterior com controle de versão, sem apagar histórico.

Nenhuma migration nova é necessária à prova local. Persistência/ativação em Production exige revisão e aprovação separadas; não está implementado um writer automático oculto.

## Administração

`/admin/ea-updates` e GET `/admin/api/ea-updates` usam autenticação administrativa existente, no-store e apenas leitura. Em desenvolvimento, habilitar explicitamente FUTSCOUT_EA_TRACKING_LOCAL_READ_ENABLED=1 e FUTSCOUT_EA_TRACKING_DIR absoluto. Não retornar paths ou segredos ao cliente. O painel mostra detecção, último snapshot, contagens, alterações por campo, conflitos e correspondência no catálogo quando fornecido. Última sincronização é null até existir escrita confirmada.

Em Production a leitura local é deliberadamente desabilitada: Vercel não acessa o disco do worker. A evolução documentada em `ea-roster-tracking-activation.md` acrescenta leitura dos metadados selecionados no PostgreSQL, mediante DDL revisado e flag explícita; sem isso responde 503. Não há endpoint público de escrita. Cobertura exibida é da fonte/linhagem identificada, não de todos os jogadores jogáveis por inferência.

## Validação

16 testes direcionados: classificações, idempotência, retorno, identidade, fontes parciais, escopos, datas, zeros, bloqueio de mercados, falha real de publicação, reconciliação somente leitura, autenticação, limites HTTP e 429. Testes usam dados sintéticos/mocks, sem consultas ao provedor ou banco. TypeScript e lint dos arquivos afetados são gates locais; nenhum dado FC27 foi reextraído nesta implementação.
