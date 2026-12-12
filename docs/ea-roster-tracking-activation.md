# EA FC — validação real e preparação da ativação

Estado histórico desta etapa. A evolução posterior do writer Game, escopo masculino e migration ensaiada está em `ea-roster-tracking-male-release.md`; as pendências abaixo não substituem esse resultado mais recente.

04/12/2026, America/Cuiaba. Implementação na beta-next. Sem escrita no banco, migration aplicada, cadastro, push ou deploy nesta operação.

## Baseline real

Foram reutilizados os exports existentes, sem decodificar novamente os binários. Recibos privados, relatório por campo e candidatos estão em `audit/output/ea-tracking-real-20261204/`. Catálogo comparado: snapshot já atestado de 04/12/2026 17:32:04 UTC, 23.084 jogadores; não houve nova leitura de Production.

| Fonte | Jogadores | Masculinos | Femininos | EA IDs no catálogo | Fora do catálogo |
|---|---:|---:|---:|---:|---:|
| Economico A | 21.868 | 19.600 | 2.268 | 18.051 | 3.817 |
| Economico B | 21.869 | 19.601 | 2.268 | 18.052 | 3.817 |
| Squads oficial PC64 1199 | 22.154 | 19.826 | 2.328 | 18.052 | 4.102 |

Baseline prioritário: **elenco oficial 1199**, melhor fonte oficial completa localmente disponível. Recibo já existente: host eafc27.content.easports.com, modo main-not-fut, TLS verificado; SHA-256 original `1f9c086ea97c48273e78e330ff80eb0cb938cefc6edc94d2baed43f206788864`. Versão 1199 comprovada pelo recibo. O nome codifica 23/11/2026, mas **data efetiva de publicação permanece null**. Não foi consultado o servidor para afirmar que 1199 ainda é o elenco mais recente.

Cobertura de cadastro desse snapshot: 18.052/22.154 (81,48%). Masculinos: 18.052/19.826 (91,05%); femininos: 0/2.328. Os 4.102 candidatos são 1.774 masculinos e 2.328 femininos, sujeitos a aprovação de escopo e identidade; nenhum foi criado. Presença no Squads comprova população dessa versão, não garantia de inclusão na inicialização de qualquer carreira.

Os seis fictícios já classificados no manifesto econômico anterior foram reutilizados como evidência; nenhum está nesse baseline oficial. Não há evidência suficiente para classificar os demais por origem real/fictícia/gerada apenas pelo ID ou presença. Os 22.154 ficam sem essa classificação adicional por este teste, não rotulados automaticamente como reais. As diferenças brutas de nascimento contra o catálogo arquivado (218 por fonte) são verificações mecânicas, **não revogam exceções de identidade anteriormente aprovadas**, nem significam 218 novos conflitos não resolvidos.

Dos cadastrados com ID EA, 5.032 não estão no baseline 1199. As evidências históricas já existentes comprovam presença em edição anterior para 3.157 deles; os outros 1.875 não foram classificados pelo subconjunto histórico disponível. Não interpretar ausência como aposentadoria, remoção universal do FC27 ou motivo para excluir cadastro. Os jogadores sem ID EA não entram nesse denominador.

## Campos e validação real

Relatório numérico completo dos **152 campos** por fonte em `report.private.json`. No Squads oficial: overall e potencial preenchidos para 22.154; salários brutos positivos 526, zeros 21.628; contratos anuais preenchidos 22.154; cláusulas positivas 96, zeros 22.058. Zero em posição pode significar goleiro; contadores positivos não representam semântica de ausência. Zeros salariais ou de cláusula não foram convertidos em afirmações de inexistência.

As três fontes passaram na repetição idempotente e rejeitaram fonte incompleta sem gerar REMOVED. A/B têm gestores e clubes diferentes, segundo o recibo existente; foram registradas como linhagens distintas. Todas as comparações cruzadas de fonte/linhagem foram rejeitadas como atualizações oficiais. **Não há duas versões oficiais completas compatíveis nesta configuração para comprovar ADDED/REMOVED/RETURNED/UPDATED temporais com dados reais**; essas classificações continuam cobertas pelos testes sintéticos anteriores. Não inventar uma versão intermediária nem remover IDs para simular uma atualização real.

Scan local: três arquivos, 42.432.117 bytes examinados; segunda leitura retornou zero alterações. A revisão repetida retornou UNCHANGED_NO_NEW_REVIEW_WRITE. Primeira observação é distinguida de alteração efetiva. Nenhum campo econômico, identidade ou valor de mercado foi gravado.

Uma fila durável conserva hashes ainda não conferidos mesmo quando o próximo scan não detecta mudança. Apenas ingestão completa aceita reconhece o hash; fonte parcial não limpa a fila. Há uma pendência local: Squads de hash `406dd9300f489f51a764bc36ace8223e69bf8cbc3f3bb855a213c6d1253b4e55`, que não é o binário oficial 1199. Seu export completo reutilizável não foi configurado; as análises antigas pontuais não bastam para tratá-lo como novo snapshot oficial. Não foi reextraído nem chamado de atualização oficial. A/B e o Squads 1199 já validados foram reconhecidos sem repetir a extração.

## Ponte de persistência e painel

`services/eaRosterPublication.ts` coordena aprovação exata do snapshot, lote explícito de até 50 ratings, hash do conteúdo e versão esperada da seleção. `eaRosterPublicationStore.ts` reutiliza o Prisma fornecido e `persistEaRatingSnapshots` existente, numa transação Serializable sem retry. O writer mantém a verificação de compatibilidade com o estado já aceito do catálogo; não foi enfraquecido para forçar atualizações. Saves/Squads não são rotulados como ea-ratings: tentativas de enviá-los a esse writer de ratings são rejeitadas. Podem ser publicados apenas seus metadados de observação, com ratings vazio.

`eaRosterPublicationJournal.ts` preserva intent durável antes da transação e publica confirmação por substituição atômica depois da leitura independente. Falha de gravação/publicação deixa PENDING; nova execução fica bloqueada até reconciliação. O ID está no journal. `reconcileRosterPublication(store,id)` só lê registro e seleção, classificando SELECTED, RECORDED_NOT_SELECTED ou NOT_RECORDED, sem replay. Falha/commit indeterminado não dispara outra transação.

`rollbackRosterSelection` requer seleção/versão esperadas, pai imediato e referência de decisão. Produz novo recibo imutável que seleciona o snapshot anterior, sem apagar observações, restaurar dados Real ou mexer no catálogo. Confirma por leitura independente. A aprovação de rollback deve ser explícita; nunca executar automaticamente após uma falha.

DDL mínimo em `audit/ea-roster-tracking-metadata.candidate.sql`: duas tabelas de **metadados**, índice por escopo/data, FK composta de seleção, versão e trigger de imutabilidade. Não altera Player, Club, League, economia ou mercados. É candidato fora da pasta de migrations executáveis: ainda exige revisão, ensaio PostgreSQL descartável e promoção ao fluxo Prisma após conferir o histórico correspondente. Nenhuma migration foi aplicada ou histórico alterado.

Após esse gate, o painel administrativo usa o runtime pooled existente para ler apenas a seleção publicada quando FUTSCOUT_EA_TRACKING_METADATA_READ_ENABLED=1. Mantém ownerSession, no-store e erros sem segredos. Não habilitamos essa variável nem publicamos metadados em Production. Vercel só atende a leitura leve; worker permanece local. A flag de leitura **não habilita sincronização**. A página pública de histórico permanece futura.

Cache: o painel é no-store. Publicação de metadados e snapshots aceitos não altera Player/Club/League nem requer invalidar todo o catálogo. A futura aplicação de deltas Game deve reutilizar invalidação transacional existente, direcionada somente aos IDs realmente alterados, depois do commit confirmado. Não há chamada de invalidação global ou regravação de UNCHANGED.

**Limite restante de escrita:** esta ponte registra observações e ratings já aceitos. Aplicar diferenças novas de Squads/save a atributos, clubes e disponibilidade Game exige um writer/seleção próprios desse contexto. O sync legado altera campos compartilhados; conectá-lo diretamente violaria a preservação de Real e potencial FutScout. Esses deltas permanecem PREPARE/HOLD, não são declarados sincronizados. Não há automatismo de cadastro de candidatos ou de importação econômica.

## Operação e agendamento

Configuração local privada: `audit/output/ea-tracking-real-20261204/monitor.private.json`, autoWrite=false, watch de Squads e CmMgrC, sem probe oficial habilitado.

```powershell
node --import tsx scripts/runEaRosterTracking.ts scan audit/output/ea-tracking-real-20261204/monitor.private.json
node --import tsx scripts/runEaRosterTracking.ts review audit/output/ea-tracking-real-20261204/monitor.private.json
node --import tsx scripts/runEaRosterTracking.ts reconcile audit/output/ea-tracking-real-20261204/monitor.private.json
```

Automações locais do Codex criadas e ativas, em Scheduled neste dispositivo: `monitorar-arquivos-ea-fc-diariamente` (09:00 diária) e `conferir-elencos-ea-fc-quinzenalmente` (sexta-feira, 10:00, a cada duas semanas), horário local America/Cuiaba. Não são serviços independentes nem tarefas Windows: dependem do Codex/computador disponível. Ambas proíbem banco, migrations, downloads, extrações, cadastros e deployment. Só leitura do jogo e checkpoints locais.

Quando um Squads mudar: confirmar versão/procedência e obter export completo pelo leitor existente; comparar escopo compatível; reter conflitos; preparar aprovação. Para economia nova, avaliar carreira nativa com o novo elenco, sem exigir outra carreira para simples detecção/atributos. Mudança de save não significa atualização oficial. Sem fonte oficial de metadados autorizada, a revisão quinzenal relata a lacuna de atualidade, sem inventar um endpoint ou baixar arquivos.

## Gates finais

1. Revisar este resultado, candidatos e escopo masculino/feminino.
2. Ensaiar/aprovar o DDL de metadados em ambiente isolado e promover a migration; preparar release seletiva, preservando o checkout já modificado.
3. Aprovar publicação manual dos metadados; confirmar por leitura independente e só então habilitar a leitura no painel/deploy validado.
4. Validar seleção Game antes de permitir novos patches de Squads/save. Escrita automática continua desativada mesmo após os metadados.

Nenhum valor de mercado, salário publicado, contrato, cláusula, identidade, atributo ou potencial foi alterado nesta operação. Essa afirmação decorre da execução exclusivamente sobre arquivos e testes mockados; não de uma nova auditoria de Production.

Validação desta etapa: 14 testes direcionados distintos (sete de publicação/rollback/journal, quatro de detecção, dois de fronteira administrativa e um da CLI/fila), TypeScript e lint afetado. Componentes estáveis e extração não foram retestados. O DDL candidato ainda não foi ensaiado em PostgreSQL; esse gate permanece explícito antes de promover a migration. Não foi criado um SHA de publicação nem executado build/deploy de uma release misturada com as alterações locais anteriores.
