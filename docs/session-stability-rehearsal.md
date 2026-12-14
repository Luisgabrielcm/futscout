# Estabilidade e custo da exploração por sessão

Complementa `session-app-rehearsal.md`. Não autoriza clone, conexão, preparação,
consulta ou escrita em Production, merge ou deployment. Artefatos de runtime
privados não são publicados pelos ensaios.

## Evidências e hipóteses

A tentativa privada 2 mostrou P2028 com transação explicitamente expirada após
61.242 ms (limite 60.000), P1017/ConnectionClosed ao iniciar outras transações,
HTTP 200 com corpo incompleto e processos com CPU/memória elevados. O status
200 sozinho não comprova SSR bem-sucedido depois de iniciada a transmissão.

Os códigos não provam uma causa comum. A duração da rede/pool/proxy do clone
não é reproduzida pelo PostgreSQL local. Os logs disponíveis não demonstram
quem encerrou aquelas conexões. Não aumentar timeouts nem reexecutar
silenciosamente consultas para transformar falhas em sucesso.

O helper `withPrismaReadOnly` já contém o encerramento gerenciado por sentinel:
nunca enviar ROLLBACK manual dentro da transação gerenciada. A correção de
assertion READ ONLY do commit 3f7f98c também já integra o candidato. Não foi
encontrado nos refs locais/remotos consultados outro patch P2028 posterior
identificável para incorporar por nome. Preservar ambos os mecanismos;
eles não removem o limite de duração nem corrigem transporte.

## Correções verificáveis

- PrismaClient compartilhado por processo também em produção, separado por
  modo de acesso. Entradas de servidor repetidas não criam clientes/pools novos
  desnecessariamente; o cliente não é desconectado ao final de cada requisição.
  Aquisição/estabelecimento da conexão tem limite de cinco segundos antes de
  BEGIN, em vez do default sem limite do pool. Não aumenta o timeout gerenciado
  de 60 segundos nem adiciona retries. Requisições abandonadas de longa duração
  motivaram esse limite defensivo; o recibo não prova sua causa histórica.
- O adapter de Preview serializa SQL concorrente no mesmo socket e aguarda a
  fila antes do encerramento idempotente. SET/SHOW e todas as rejeições de
  escrita/controles permanecem. Não há ping/retry automático, nem remoção dos
  checks de snapshot, bindings e identidade.
- O leitor manual só permite o fallback de pré-instalação para 42P01/P2021.
  Falhas de transporte, timeout e permissão não significam ausência de uma
  referência prioritária. O leitor de pesquisa já possuía essa distinção.
- Pertinência ao escopo de contexto usa Set em vez de buscas lineares
  repetidas, sem alterar ordem, unicidade, autenticação ou scope.
- Números econômicos são validados/calculados no mesmo snapshot; células
  visuais são formatadas sob demanda para a página selecionada. A validação
  salarial é compartilhada com a apresentação, incluindo identidade,
  composição, fonte e URL. Não cachear valores mutáveis entre requisições.
- Catálogo concluído e erro têm marcadores explícitos para os testes.
  Streaming pode manter HTTP 200; erro visível não é catálogo vazio válido.
  Recuperação exige intenção do usuário, sem refresh/retry automático.

## Reprodução de conexões

`scripts/sessionConnectionRehearsal.mjs` não aceita URL de banco. Cria PG17
loopback, confere diretório/database próprios e instala apenas tabelas de
fixture e conta SELECT. O child recebe arquivo temporário da própria execução.
O proxy TCP opera somente entre loopback e esse cluster. Credenciais e
diretório são removidos ao final, inclusive quando um caso falha.

```sh
SESSION_DB_TOOLING_ROOT=/tmp/session-tools node scripts/sessionConnectionRehearsal.mjs
```

Casos: prova server-side de somente leitura; escrita bloqueada; backend idle
encerrado e expurgado; reset antes de BEGIN com P1017 e exatamente uma
tentativa; backend ativo encerrado; reset durante SQL; reset durante ORM;
P2028 por CPU além do orçamento da transação; quarenta leituras seguintes com
pool ocioso de tamanho um, zero fila e dados intactos. Erros originais são
registrados por categoria/código, sem SQL, URLs ou credenciais. A forma de erro
difere entre ORM, raw SQL e o momento do fechamento (inclusive erro pg sem
código). Não reclassificar diferenças do driver como aprovação da conexão.

## Aplicação completa e medições

O workflow usa 24.612 jogadores sintéticos. O runtime real tem papel SELECT
com default_transaction_read_only=on; os testes de conexão exercitam
separadamente o adapter de Preview real. O gate pooled do Preview não é
enfraquecido para aceitar uma URL local. Next, router, navegação e componentes
não são substituídos. Imagens/fontes ausentes da fixture mantêm os fallbacks;
isso não homologa o conteúdo dos 21 artefatos privados nem ativos externos.

`SESSION_LONG_JOURNEYS=1` executa oito sessões: PT/EN × 390/1.280 px × 12/20
passagens concluídas. Registra URLs depois de comprovar conteúdo e aguarda a
nova rota/aba, evitando validar o DOM da página anterior durante streaming.
Inclui exclusão, filtros, limites de páginas 1/2, comparação/remoção, rolagem,
favoritos, descoberta, perfis consecutivos e alternância Game/Vida Real.

`SESSION_CONNECTION_FAULTS=1` encerra apenas conexões idle do papel runtime
descartável; a próxima requisição independente deve trazer 24 cards. Depois
revoga temporariamente SELECT de Player nesse cluster, exige erro visível e
zero cards aprovados, restaura o grant e verifica recuperação pelo botão do
usuário. É falha controlada de infraestrutura de teste, não alteração em um
banco operacional. Registrar separadamente falhas injetadas e normais.

`--journeys-only --reuse-build` é uma reexecução explícita das jornadas após
correção do harness, com as medições anteriores preservadas. Não conta como
novo build ou medição. Os gates finais usam build novo e todos os casos.

O observador opt-in `sessionRuntimeMetrics.mjs` mede duração, CPU, RSS/heap e
atraso do event loop por resposta. Havendo sobreposição, CPU inclui o trabalho
concorrente do processo. Não é profiler por função nem medição exata do
projetor. As seis medições HTTP/SQL continuam sequenciais com sete amostras
quentes, p95 como máximo das sete; restart de Next não é cache frio PostgreSQL.

No PR 75, `sessionPairedControl.mjs` prepara checkout temporário do código
468d994 no mesmo runner antes do candidato. Copia apenas o harness/observador
atuais, mantendo fixture, volume, amostras, instrumentação e dependências;
não copia dados privados. O controle não executa jornadas nem faults opcionais.
Ambos usam clusters locais independentes com dados sintéticos iguais. A ordem
controle/depois é fixa: variação de runner/cache continua uma limitação e não
autoriza alegar capacidade de tráfego. Publicar deteriorações também.

Relatórios/capturas sintéticos e recibos de descarte são artefatos do workflow.
Fonte, HEAD e árvore finais, comparação e limitações ficam no PR. O ensaio
privado futuro ainda deve confirmar os bindings, transporte pooled e sessões
representativas; esta etapa não o executa nem autoriza seu consumo.
