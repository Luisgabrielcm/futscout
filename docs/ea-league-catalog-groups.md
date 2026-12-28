# Categorias do catálogo EA FC — correção para revisão

## Base e evidência

Base: `fd3dfc54264625622289d3d9cac58b0b099d46c5`, deployment público conferido `dpl_7PfAzgk8hruUMxh5jwhD1bDbxTif`. Esta correção não foi publicada.

EA FC27 masculino, elenco **1202**. Snapshot `1b39c9734014fd54daac0ffd33fa0a73950d2bc2f50f08e2749524fe7914d973`; SHA-256 da fonte `970513498cafc50334ca33ac6932bb045812c9f0406b01b942ed5c9f82e4fdc1`.

A regra anterior admitia apenas as 34 identidades de ligas de carreira. Excluía expressamente os dois agrupamentos, pois presença de clubes não comprova uma liga completa. O produto agora admite também categorias de navegação: isso não muda a conclusão sobre licenciamento ou jogabilidade da competição inteira.

Reutilizamos os membros já versionados em `gameCareerClubDirectory.ts`, `fc27CareerLeagues1202.json` e `restOfWorldGame.ts`. A origem das identidades de carreira é o commit `0d673c6c83761c71938ca3c1da097d30ded02ae9`. A seleção precisa coincidir em edição, versão, snapshot e hash. Não há associação por nome nem fallback para todas as ligas externas.

## Categorias incluídas

O resultado derivado é **36 categorias**, não um limite fixo. Busca, ordenação, total e paginação usam o conjunto elegível completo antes de recortar a página (24 + 12).

| Categoria | ID EA | ID local/categoria | Clubes públicos da fonte | Tipo |
| --- | --- | --- | ---: | --- |
| 3F Superliga | 1 | cmt9ctsxc03xvukucfasxm83t | 12 | CAREER_LEAGUE |
| 1A Pro League | 4 | cmt9bm48f01cyukuceuen03tr | 18 | CAREER_LEAGUE |
| Eredivisie | 10 | cmtd9cvkm019boguc5jeujodz | 18 | CAREER_LEAGUE |
| Premier League | 13 | cmt92ouaa0000hwuc3mmpqdvt | 20 | CAREER_LEAGUE |
| EFL Championship | 14 | cmt9cn4x903jhukuctl70f0n1 | 24 | CAREER_LEAGUE |
| Ligue 1 McDonald's | 16 | cmt94s5bs000m5gucea56g6vg | 18 | CAREER_LEAGUE |
| Ligue 2 BKT | 17 | cmt9ekar7005c1suckjql1hd7 | 18 | CAREER_LEAGUE |
| Bundesliga | 19 | cmt7hnpph0000z0ucroxfcazy | 18 | CAREER_LEAGUE |
| Bundesliga 2 | 20 | cmt9d9yzg04znukuczx9cgidr | 18 | CAREER_LEAGUE |
| Serie A Enilive | 31 | cmt987w77005exoucgs0iro0p | 20 | CAREER_LEAGUE |
| Serie BKT | 32 | cmt9c850x02nfukucwm8657h5 | 20 | CAREER_LEAGUE |
| MLS | 39 | cmt99do1v0025vsucfwh0wtco | 30 | CAREER_LEAGUE |
| Eliteserien | 41 | cmt9coo6003nbukuc6lkgnwmb | 16 | CAREER_LEAGUE |
| Scottish Prem | 50 | cmt9bqcur01lrukucj5mdg07t | 12 | CAREER_LEAGUE |
| LALIGA EA SPORTS | 53 | cmt94rzm4000b5gucw3hp7cx7 | 20 | CAREER_LEAGUE |
| LALIGA HYPERMOTION | 54 | cmt9d4pi304mtukucja4z7u2q | 22 | CAREER_LEAGUE |
| Allsvenskan | 56 | cmt9fu0ae02rd1sucnoizd50d | 16 | CAREER_LEAGUE |
| EFL League One | 60 | cmta7vu7o02496wucuxpwquwr | 24 | CAREER_LEAGUE |
| EFL League Two | 61 | cmtaeiyxf06iv9gucrl6c0tgf | 24 | CAREER_LEAGUE |
| SSE Airtricity PD | 65 | cmtakrz8k05hlq0ucue6rdb9a | 10 | CAREER_LEAGUE |
| PKO BP Ekstraklasa | 66 | cmt9fwhb402wv1suchlrareu6 | 18 | CAREER_LEAGUE |
| Trendyol Süper Lig | 68 | cmt99979i00brt4uc8h2cv0d2 | 18 | CAREER_LEAGUE |
| Ö. Bundesliga | 80 | cmt9f4vwv01c91suc25b5ctd1 | 12 | CAREER_LEAGUE |
| K League 1 | 83 | cmt9eyo4u00y41suczayaz18g | 12 | CAREER_LEAGUE |
| Brack Super League | 189 | cmt9cdhm202ycukuc9eatc0la | 12 | CAREER_LEAGUE |
| Liga Portugal | 308 | cmt99o0480055ugucogcv1tys | 18 | CAREER_LEAGUE |
| SUPERLIGA | 330 | cmt9gcakd03tm1sucmbno6tuo | 16 | CAREER_LEAGUE |
| Liga MX | 341 | 3f3a4324-450b-4bc6-9732-b1692e1ca9b8 | 18 | CAREER_LEAGUE |
| ROSHN Saudi League | 350 | cmt99f99p005gvsuclbx5elkf | 18 | CAREER_LEAGUE |
| A-League | 351 | cmt9i85450055q4ucarbpij51 | 12 | CAREER_LEAGUE |
| LPF | 353 | cmt9b3q3i00alukuc087t3u4x | 30 | CAREER_LEAGUE |
| CSL | 2012 | cmt9f016a011q1suczc7j6xy8 | 16 | CAREER_LEAGUE |
| 3. Liga | 2076 | cmtad946t03lq9gucelzi806s | 20 | CAREER_LEAGUE |
| ISL | 2149 | cmtacvytc02r59guc438hbrlo | 13 | CAREER_LEAGUE |
| Brasileirão Série A | — (grupo parcial) | ea-club-group-brasileirao-serie-a | 14 | BRAZIL_CATALOG |
| Resto do Mundo | 76 (grupo) | resto-do-mundo | 21 | REST_OF_WORLD |

Brasileirão identifica 14 clubes do catálogo, sem afirmar liga completa licenciada ou jogável. Resto do Mundo identifica 21 clubes do agrupamento EA 76, sem tratá-lo como liga doméstica. Bahia EA 1598 pertence aos dois conjuntos; são 34 clubes distintos nos dois grupos.

Os 611 IDs das ligas nativas e os dois grupos totalizam 645 clubes públicos existentes e distintos. A listagem geral de Clubes permanece com seus 632 IDs: a mudança não cria clubes nem amplia silenciosamente aquela seleção. Treze clubes brasileiros existentes tornam-se encontráveis pela categoria específica.

## Exclusões e pendências

O inventário consistente, somente leitura, examinou os 415 registros de League: 34 admitidos como ligas, um brasileiro representado apenas como grupo parcial e 380 sem evidência versionada de categoria para a seleção. A relação individual completa está no CSV entregue com a revisão. Ausência dessa evidência não é afirmação de que a competição inexiste no jogo.

As demais identidades visuais foram examinadas separadamente. Estas seis ficam retidas:

| Identidade | ID EA | Motivo |
| --- | --- | --- |
| UEFA Champions League | 223 | Identidade/asset sem lista de membros EA comprovada para esta navegação |
| UEFA Europa League | 224 | Identidade/asset sem lista de membros EA comprovada para esta navegação |
| UEFA Conference League | 226 | Identidade/asset sem lista de membros EA comprovada para esta navegação |
| UEFA Super Cup | 232 | Identidade/asset sem lista de membros EA comprovada para esta navegação |
| CONMEBOL Recopa | 1015 | Identidade/asset sem lista de membros EA comprovada para esta navegação |
| Carabao Cup | 202 | Identidade/asset sem lista de membros EA comprovada para esta navegação |

Um asset compartilhado de División Profesional também não comprova membros do grupo. As identidades visuais já representadas pelas categorias canônicas são deduplicadas. As seleções especiais 111596, 132727 e 132728 continuam fora dos grupos de clubes, conforme a regra existente.

Os IDs locais e slugs das 34 ligas coincidem com o manifest. O campo legado League.externalId está ausente em 33 e coincide em uma; não há conflito não nulo observado. A identidade explícita versionada é usada, sem preencher esse campo no banco.

## Game e Vida Real

As categorias são navegação. Os links preservam membershipContext; o leitor usa a composição Game ou Real correspondente. Nenhuma categoria é escrita em Club.league, nem substitui vínculos Real, jogadores ou snapshots. Os campos de liga já devolvidos pelo leitor de clubes são preservados; a revisão não os certifica novamente como liga doméstica Real (há metadados legados, por exemplo Libertadores em um card). Assets são resolvidos pelo Registry no contexto correspondente; ausência mantém fallback.

## Validação

- 47 testes direcionados aprovados; TypeScript, lint, build completo e diff-check aprovados. Lint mantém um aviso preexistente em eaSelectionProjection.ts.
- Leitores reais em fixture PostgreSQL completa e somente leitura: quatro combinações PT/EN × Game/Real, 36 categorias, 14/21 membros, busca, paginação e invariância dos vínculos existentes.
- 160 controles HTTP locais aprovados: 24 controles de diretório/grupos e abertura dos 34 clubes distintos em PT/EN e Game/Real (136 perfis).
- Inspeção hidratada desktop (viewport solicitado 1365, efetivo 1366) e mobile 390: categorias, avisos, pesquisa, links, contextos e ausência de overflow. Console sem erros nas páginas inspecionadas.
- Uma primeira consulta Real excedeu 45 s. Causa indeterminada; registro preservado. Controles não confirmados foram retomados com o mesmo limite, sem repetir os já aprovados, e passaram.

Nenhuma escrita no banco, migration, commit, push, Preview remoto ou promoção. O checkout original foi preservado; esta é uma worktree isolada para revisão.
