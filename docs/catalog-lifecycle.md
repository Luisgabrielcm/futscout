# Ciclo de vida do catálogo em staging

O candidato processa elencos reais de forma local. Nenhum job existente foi ativado. Não há cliente de banco, token de fornecedor, deploy ou alteração de configurações no runner.

## Executar

Use o worktree `codex/fc27-weekly-catalog` com o runtime e o leitor já instalados. A configuração do worker semanal aceita `lifecycleStorageDir` opcional, relativo à configuração privada. Com esse campo, a checagem semanal passa o snapshot confirmado ao staging persistente. Sem ele, mantém o comportamento anterior. `--manual` ignora somente a frequência.

```powershell
node --import tsx scripts/runEaWeeklyCatalog.mts CAMINHO_DA_CONFIG --scheduled
node --import tsx scripts/runEaWeeklyCatalog.mts CAMINHO_DA_CONFIG --manual

# Ensaiar com os três arquivos já armazenados, sem consultar a EA:
node --import tsx scripts/runCatalogLifecycle.mts stage STAGING BASELINE_JSON SNAPSHOT_JSON IDENTIDADES_JSON
node --import tsx scripts/runCatalogLifecycle.mts status STAGING
node --import tsx scripts/runCatalogLifecycle.mts player STAGING ID_EA HASH_DO_ESCOPO pt
node --import tsx scripts/runCatalogLifecycle.mts daily STAGING
node --import tsx scripts/runCatalogLifecycle.mts drain-cache STAGING CACHE_DIR 10
node --import tsx scripts/runCatalogLifecycle.mts reconcile STAGING
```

A importação inicial registra o baseline sem enfileirar o catálogo antigo. Cada edição, plataforma e linhagem tem seleção própria. O histórico conserva os eventos e as revisões locais, inclusive o último Game conhecido e a versão em que foi observado. Remover do elenco muda disponibilidade; jamais exclui identidade ou altera Real. A leitura local devolve o aviso PT/EN e a versão do último Game. Quando a captura de identidades não inclui slug, o slug conhecido de Production não é inferido nem reescrito.

## Evidência e controles

- Reutiliza o mesmo leitor, manifesto oficial, adaptador Career Reader e comparação de snapshots canônicos da preparação semanal. As linhas nativas completas continuam nos arquivos de origem e o estado local guarda seu hash e os campos físicos selecionados. Uma mudança apenas nativa também pode ir para a fila.
- Fonte incompleta, fora de ordem, schema incompatível e substituição em massa ficam retidas. Além do controle existente de queda de população, mais de 5% de saídas em um elenco com pelo menos 100 jogadores exige revisão mesmo quando novos IDs compensam a contagem. Conflitos de EA ID, ID interno ou nascimento são isolados.
- O estado e os recibos usam escrita durável e revisão esperada. `reconcile` identifica o estado anterior, posterior ou divergente. Quando o hash foi confirmado e não há lock ativo, `confirm-reconcile STAGING HASH_DO_ESTADO` registra explicitamente a reconciliação. Não há repetição automática de requisição ou tomada de lock abandonado.
- `rollback STAGING REVISAO_ATUAL HASH_DA_REVISAO_ANTERIOR HASH_DO_ESCOPO` restaura a seleção Game local. Preserva os cadastros, fatos Real, histórico e orçamento. Não há exclusões nem alterações em Production.
- Fila com prioridades, deduplicação por escopo, ID, revisão e tipo, backoff exponencial, máximo de oito tentativas e reserva de créditos antes de I/O. O orçamento deste staging é zero. Falhas indeterminadas exigem conciliação; HTTP 429 para o lote. O job diário não cria duplicata para uma pendência Real aberta. Os recibos e o comando `status` são a evidência para alertas de operação; não é feito envio externo.
- Fetch de retrato só pode ser enfileirado para um cadastro novo, sem identidade anterior no catálogo. Sem retomada de Running Style ou de fotografias antigas. Campos brutos de salário e cláusula continuam com unidades desconhecidas quando a fonte não as confirma; zero não é ausência comprovada.

## Adaptadores e publicação

O cache do runner aceita pacotes `<id-da-tarefa>.json` vinculados a ID EA, nascimento, tipo e revisão. `evidenceHash` é o hash canônico do pacote sem esse campo. O adaptador local consome observações Real com data, fonte HTTPS, evidência de identidade e direito comercial. Observações vazias, antigas, contraditórias na mesma data ou sem comprovação não substituem fatos existentes. O runner não abre fontes externas por conta própria. Tarefas de mídia, perfil e economia exigem os componentes especializados; um pacote genérico de cache não autoriza esses itens.

O estado local **não é Production** e seus identificadores `draft-*` não devem ser gravados como identidades públicas. Antes de ativar publicação automática:

1. Vincular os lotes de novos IDs ao manifesto e aos escritores `eaMaleImportBatches`, com evidência de prioridade, clube e identidade. Validar o mapa interno após staging. Não usar catálogo estático ou uma carreira individual como prova de remoção.
2. Conectar a seleção Game e o aviso do perfil ao leitor versionado, validando os overlays nativos hoje fixos no 1199 e a cronologia do snapshot 1202. Usar a promoção com seleção esperada e rollback por ponteiro da publicação existente. Nenhuma rota pública foi alterada neste candidato.
3. Ligar os adaptadores autorizados de retrato, referências, estatísticas e os fluxos existentes de movimentação Real (`realOnlyTransferPreparation`). O cache local e os adaptadores testados não habilitam consultas a fornecedores nem publicam atualizações reais. Usar writers econômicos próprios com suas unidades e bloqueios.
4. Ensaiar o writer e a invalidação pública PT/EN com os dados reais em destino isolado. Medir operações do banco e prever retenção de snapshots/recibos. O armazenamento local é para ensaio; as duas revisões e o checkpoint do 1202 ocupam aproximadamente 274 MB além do cache de aquisição. Antes de executar milhares de tarefas pagas ou migrar para função serverless, usar persistência incremental e compartilhada para a fila, sem copiar o catálogo inteiro a cada tarefa. O modo cache-only não avança tentativas quando nenhum pacote existe.

## Frequência e custo para decisão

| Job | Frequência preparada | Fonte e custo de execução |
| --- | --- | --- |
| EA | Semanal, quarta-feira às 09h em America/Cuiaba, e manual | Manifesto oficial PC64; 4–5 leituras por mês, aproximadamente 8 KiB por leitura. Uma chamada e ~3,9 MB adicionais quando houver versão nova, pelo tamanho observado no 1202. |
| Vida Real | Diária, sem ativação | Cache validado e fontes autorizadas quando houver integração aprovada. Zero créditos no ensaio. |
| Enriquecimento | Após staging e reprocessamento diário, sem ativação | Cache em primeiro lugar. Chamadas pagas bloqueadas pelo orçamento zero. |

Nenhuma função Vercel ou operação Prisma foi executada pelo staging. Não se presume que futuras escritas serão gratuitas: Vercel mede uso de funções e Prisma Postgres contabiliza operações e armazenamento conforme o plano. O custo de uma execução Codex agendada depende da franquia da conta. Confirmar plano, uso existente, retenção e custo do writer ensaiado antes de produção. Referências: [limites Vercel](https://vercel.com/docs/limits), [agendamentos Vercel](https://vercel.com/changelog/cron-jobs-now-support-100-per-project-on-every-plan), [Prisma Postgres](https://www.prisma.io/docs/postgres) e [pooling Prisma](https://www.prisma.io/docs/postgres/database/connection-pooling).

## Ensaio 1199 → 1202

Os arquivos privados ficam em `audit/output/fc27-weekly-catalog-20261216/lifecycle-rehearsal-v2/` no workspace principal. O replay local avançou para a revisão 2: 253 entradas adicionadas ao staging, 7.144 atualizadas (inclusive mudanças nativas complementares), 151 marcadas indisponíveis e 8.621 tarefas pendentes. A revisão de identidade inclui 225 IDs, inclusive sinais no catálogo fora do subconjunto de mudanças canônicas. As contagens na fonte e as ações realmente preparadas são registradas em colunas separadas no recibo. Foram preservados 19.861 registros locais; essa contagem inclui históricos e não representa o universo publicado de 19.258 prioritários. Nenhuma consulta a fornecedor ou escrita em Production.
