# Ensaio da aplicação com PostgreSQL descartável

`scripts/sessionAppRehearsal.mjs` executa o build e o servidor Next reais com
um cluster PostgreSQL 17 novo em loopback. Ele não aceita uma URL de banco
externo. Cria um catálogo explicitamente sintético, confere o diretório e o
marcador do cluster e usa uma conta de leitura no runtime. O schema é criado
somente nesse banco vazio por `prisma db push`; o seed e as sincronizações do
projeto não são executados. O cluster temporário é removido ao terminar.

O ensaio não substitui a homologação com os artefatos privados aprovados.
FC IQ, PlayStyles, seleções de contexto e estados econômicos nativos FC27
não são fabricados. Os dados manuais e de mercado simulam os contratos dos
leitores existentes; não representam jogadores, fontes ou valores reais.
O schema Prisma, as definições das duas views públicas e as chaves de
identidade/referência da migration econômica manual são usados. Essas chaves
influenciam também a estimativa de cardinalidade das junções. Migrations
operacionais, triggers e todas as demais restrições adicionais de Production
não são aplicados. Não há equivalência completa de schema ou distribuição
com Production.

## Execução

Em um checkout limpo, sem `.env`, `.env.local`, `.env.production` ou
`.env.production.local`, instalar as dependências normais com `npm ci` e as
ferramentas separadamente:

```bash
npm install --prefix /tmp/futscout-session-tools --ignore-scripts --package-lock=false embedded-postgres@17.12.0-beta.19 playwright@1.62.1
node /tmp/futscout-session-tools/node_modules/playwright/cli.js install --with-deps chromium
SESSION_DB_TOOLING_ROOT=/tmp/futscout-session-tools \
SESSION_PLAYWRIGHT_MODULE=/tmp/futscout-session-tools/node_modules/playwright/index.mjs \
node scripts/sessionAppRehearsal.mjs
```

A instalação do navegador pode precisar das dependências do sistema. Em
Actions, o workflow `Isolated session app rehearsal` prepara essas ferramentas
sem segredos de deployment. O pacote PostgreSQL fica fora das dependências
da aplicação; sua versão está fixada e os binários são apenas de teste.
O ensaio usa o usuário atual e não cria usuários ou serviços do sistema.

O padrão são 19.258 jogadores, 5 ligas, 25 clubes, três seções econômicas
manuais e um valor de mercado por jogador, sem estimativas de potencial.
`SESSION_FIXTURE_ROWS` permite 480–50.000 jogadores e
`SESSION_BENCHMARK_SAMPLES` permite 3–30 amostras (padrão 7).
Sem `SESSION_PLAYWRIGHT_MODULE`, somente HTTP/SQL são validados; o relatório
identifica que o navegador não foi executado. `--reuse-build` é apenas uma
opção de diagnóstico local e não valida novamente o ambiente de build.

## Evidência e interpretação

O relatório JSON, log dos processos e capturas ficam em
`audit/output/session-app-rehearsal/`, ignorado pelo Git. O workflow preserva
esses arquivos como artefato. O relatório registra SHA, estado do checkout,
volume, versão do PostgreSQL, isolamento, rotas, amostras brutas e limitações.

São consumidas respostas SSR completas de 22 rotas PT/EN, além de quatro
casos de catálogo: padrão, potencial com exclusão, mercado Real e salário
Game. Para cada catálogo, o processo Next reinicia antes da primeira amostra;
o cache do PostgreSQL continua aquecido. As demais amostras são sequenciais,
com uma requisição por vez. p95 de sete amostras é o máximo observado, não
uma estimativa robusta da cauda em Production.

`pg_stat_statements` mede chamadas, tempo de execução SQL e linhas devolvidas
pela conta de runtime, por diferença antes/depois de cada resposta. Esse
tempo não inclui rede ou projeção JavaScript. O custo da projeção aparece
no tempo HTTP completo, mas não é isolado em uma métrica própria. O volume
inicial da fixture não equivale ao número exato de candidatas de cada filtro.

As quatro jornadas opcionais em Chromium usam App Router e navegação Next
reais em PT/EN, 390/1.280 px. Conferem retorno com filtros e rolagem,
comparação/remoção, borda página 2/1, overflow e ausência de chamadas de
Analytics/provedores. A rede externa é bloqueada. Elas complementam as
jornadas de componentes existentes; não cobrem dados privados indisponíveis.

Falhas e tempos altos são resultados do ensaio, não motivos para aumentar
timeouts, reduzir o volume ou enfraquecer os leitores. Antes de release,
repetir com pacote privado autorizado, dados representativos em banco
realmente isolado e configuração correspondente ao deployment candidato.
Nenhuma capacidade de tráfego, páginas por sessão ou RPM é garantida por
este teste. Merge, deployment e ativação de Analytics/anúncios ficam fora
do workflow.
