# Elegibilidade da página de Ligas — candidato para revisão

> Registro histórico da regra de 34 ligas. A revisão posterior de categorias de navegação está em [ea-league-catalog-groups.md](ea-league-catalog-groups.md); ela readmite os dois grupos sem afirmar ligas completas.

Base pública conferida em 28/12/2026: `c138d66c1f460f8b20a61226d27c82fcf35cb11a`, deployment `dpl_F7YZZgbtDziuJ74MugAy6D5TvJQm`. Este documento registra a preparação e os controles locais; os recibos da release registram separadamente Preview e eventual publicação.

## Origem e regra compartilhada

- Edição masculina: **EA FC27**; elenco **1202**.
- Snapshot: `1b39c9734014fd54daac0ffd33fa0a73950d2bc2f50f08e2749524fe7914d973`.
- SHA-256 da fonte: `970513498cafc50334ca33ac6932bb045812c9f0406b01b942ed5c9f82e4fdc1`.
- Seleção ativa conferida: `df41749a5e0870b0a60098184817d300173e62537895c379d5aeb54dd7ceac6a`.
- As identidades são reutilizadas de `lib/fc27CareerLeagues1202.json`, introduzido pelo commit `0d673c6c83761c71938ca3c1da097d30ded02ae9`. Não há uma segunda lista manual de nomes ou correspondência aproximada.

`lib/eaLeagueDirectory.ts` exige edição, versão, snapshot e hash da fonte compatíveis com essa evidência. Em outra seleção não comprovada, não admite ligas por extrapolação. Uma atualização futura precisa trazer sua evidência versionada; não basta manter o nome ou encontrar um clube na nova seleção.

A elegibilidade usa o ID EA de liga do manifest e seu vínculo local exato por ID e slug. Em Game, a identidade local é conferida antes de formar os resultados. Em Real, o mesmo predicado de identidade está nas consultas de contagem e paginação, antes da busca. Nome igual com ID diferente não concede elegibilidade. As duas listagens têm **34 ligas**, distribuídas em **24 + 10** itens; a terceira página fica vazia, sem repetir itens.

“Resto do Mundo” é um agrupamento de clubes, não prova das ligas domésticas desses clubes. O agrupamento brasileiro acrescentado anteriormente por clubes CONMEBOL/Rest of World também não comprova uma liga nativa. Ambos deixam a página de Ligas, preservando os respectivos grupos na página de Clubes. Copas não são acrescentadas ao diretório de ligas. Perfis, navegação por vínculos já existentes, registros e snapshots permanecem intactos.

O contexto Real mantém nomes, países, contagem dos clubes Real e assets Real do leitor existente. A identidade EA decide apenas a presença na listagem; não fornece tabela, calendário ou vínculo Real. Por exemplo, a fixture preserva CSL com 16 clubes Game e 18 Real.

## Validação realizada

- 36 testes direcionados passaram: elegibilidade, edição/snapshot/hash divergentes, identidade reatribuída, busca, filtros, ordenação, páginas sem duplicação, contextos de assets, preservação do diretório de Clubes e renderização PT/EN.
- `npx tsc --noEmit`, `npm run lint`, build Next completo e `git diff --check` passaram. Lint conserva um aviso preexistente de `NativeRow` em `lib/eaSelectionProjection.ts`.
- O primeiro TypeScript da worktree nova não tinha os tipos de rota gerados (`LayoutProps`); o build os gerou e a repetição do TypeScript passou, sem alteração de código para contornar isso.
- Leitores reais executados com a fixture PostgreSQL isolada em sessões somente leitura: fingerprint `86815cc00776d864e8587000c042c0db6e7d025cb1c59983e9eced12c64a5714`. Todas as 34 identidades locais coincidem por ID/slug. Nenhuma identidade ambígua encontrada entre elas.
- Em cada contexto e idioma, o leitor retornou 34, páginas 24/10/0; busca “Premier” retorna 1; “Hellas”, “Brasileir”, “Resto do Mundo”, “Rest of World” e “Carabao” retornam 0. A presença de clubes gregos/brasileiros não admitiu suas ligas.
- A regra anterior, na mesma fixture, retornava 36 agrupamentos Game e 393 ligas Real. Estes números são da fixture, não uma nova contagem HTTP de Production.
- Navegador hidratado: Game/Real × PT/EN em 390 e 1366 px (1365 solicitado, 1366 efetivamente aplicado pelo navegador). Busca, limpeza e paginação conferidas; nenhum transbordamento horizontal da página; nenhum erro de console observado. Uma navegação Real excedeu o prazo do controlador do navegador, mas a leitura subsequente confirmou a página carregada; não houve mudança de timeout ou no app para isso.
- Assets ausentes mantêm fallback: na fixture, Brack Super League em ambos os contextos, ROSHN Game e A-League/Liga MX Real foram exemplos observados. Não houve adição de imagens, e não se declara cobertura integral de carregamento.

## Escopo e revisão

Na preparação inicial, não houve commit, push, Preview remoto ou promoção. A release posterior depende da autorização do usuário e dos controles hospedados e do promotor. Não há migration, escrita de snapshots, chamada de API-Football ou alteração de jogadores, clubes e ligas. Worktree isolada: branch `codex/leagues-snapshot-eligibility`. Checkout original e arquivos pendentes preservados. Os filtros de jogadores/clubes continuam com suas responsabilidades anteriores; a mudança limita a página de Ligas.

Arquivos: `lib/eaLeagueDirectory.ts`, `services/leagueService.ts`, `app/[locale]/ligas/page.tsx`, `tests/helpers/loadCatalogModule.ts`, `tests/unit/services/eaLeagueDirectory.test.ts`, `tests/unit/services/directoryServices.test.ts`, `tests/unit/services/restOfWorldGame.test.ts` e este documento.

Evidências locais fora do código: `league-eligibility-audit.json` (lista por ID e resultados), logs de testes/TypeScript/lint/build e capturas `league-{game,real}-{pt,en}-{desktop,mobile}.jpg`. O patch para revisão não contém os dados da fixture, credenciais, configurações privadas nem capturas.
