# Etapa 1 — Classificação e Calendário reais

## Estado e isolamento

Trabalho local a partir de `work/club-real-tabs-stage1` / `58efdaecbeb5192bdf636e20daf5da36814cb402`, na branch `codex/club-real-tabs-stage1`.
O `master` remoto foi conferido duas vezes: `22bd083af0a0f84edb3e06826f47563d12d9741b`.
Durante esta tarefa, Production avançou para `dcba145fc1feb911eb362df755955f9f68090dc4`, deployment `dpl_HZoRXZSVXMWfHbSkPR9FarMGfbZj`.
Não integrar a branch inteira sobre master nem promover esta base antiga: ela já contém alterações anteriores de perfis/economia que não pertencem à entrega de clubes. A integração futura deve preservar a nova Production e transportar seletivamente os commits de clubes `aa02153`, `d83723f`, `58efdae` e a continuação desta etapa, revisando o diff final. Não houve merge, push, deploy ou escrita em Production nesta tarefa.

## Implementação

- `clubCompetitionImport`: valida envelopes completos antes da chamada seguinte; máximo quatro GETs por coleta, sem retries. IDs e participação na liga/temporada são obrigatórios.
- `clubCompetitionSnapshot`: valida formato, totais J/V/E/D, saldo, timezone e status de partida. Pontos negativos são aceitos; uma equipe pode aparecer em fases diferentes, nunca duplicada dentro da mesma fase. Grupos preservam o rótulo da fonte.
- `clubCompetitionPublication`: cria pacote determinístico de tabela e partidas, com contexto, envelopes originais, hash canônico independente da ordem JSONB e manifest por clube. Exige temporada marcada atual, datas abrangendo a coleta, cobertura de classificação e país exato. Não deduz identidades por nomes.
- Writer administrativo separado: transação serializável, bloqueio por liga, reconfirmação das identidades, revisão esperada e publicação atômica. Snapshots e recibos são imutáveis por triggers; rollback altera somente o apontador e incrementa sua revisão. Nenhum update de Player, Club, League ou tabelas econômicas.
- Leitor: usa somente o pacote selecionado, conferindo novamente liga/equipe, payloads, hashes e visibilidade PUBLIC. Não procura outra temporada quando um pacote falha. Prazo de segurança: 48 horas; vencimento, identidade alterada ou ausência de schema resultam em indisponível. A página não chama API-Football.
- Interface PT/EN: temporada por calendário conhecido da competição, grupos/fases, status traduzidos, placar não exibido como resultado em partida adiada/cancelada, UTC explícito, tabela com rolagem própria acessível por teclado. Calendário nesta etapa cobre a liga selecionada, não todas as competições do clube.

## Migrations preparadas, não aplicadas em Production

1. `20261214000000_club_competition_snapshots` (já preparada na branch).
2. `20261214010000_club_competition_publication` (pacotes, Current e triggers de imutabilidade).

Ambas foram aplicadas exatamente a bancos locais descartáveis. Baseline completo gerado do schema Prisma da branch, sem as quatro entidades novas; em seguida as duas migrations foram aplicadas na ordem. Os triggers históricos de outras features não foram reproduzidos/certificados globalmente. Os triggers desta etapa foram executados e testados. `prisma migrate diff` do banco ensaiado para o schema final retornou migration vazia. Nenhum reset ou drop de banco foi usado.

## Validações

- 17 testes focados aprovados (incluindo cobertura/serviços existentes afetados).
- 11 controles de integração no PostgreSQL 14 local: leitura inicial indisponível, publicação atômica, SQL independente, leitor Prisma real, idempotência, falha injetada, divergência de revisão/identidade, rollback, imutabilidade, resposta de COMMIT perdida reconciliada sem outro POST, expiração e contagens de jogadores/economia preservadas. Os dados deste ensaio são sintéticos; não certificam valores de jogadores de Production.
- Publicação local de um clube: 207 ms; rollback/revisão seguinte: 64 ms; reconciliação de resposta perdida + reversão: 80 ms. Medições locais, sem extrapolação para Vercel.
- 10 controles visuais dos componentes e 17 controles de rotas Next completas, PT/EN, 390/1365 px: HTTP 200, temporada, clube correto, largura da página sem overflow, rolagem dentro das tabelas, estado indisponível e ano civil; catálogo local 200 e API admin anônima 401. Não foi feito login do proprietário.
- Prisma validate, TypeScript, lint do código (excluindo artefatos gerados em `audit/output/**`) e build webpack aprovados. A primeira tentativa de build compilou, mas falhou porque o ambiente isolado não tinha SITE_URL; a segunda usou SITE_URL localhost e o banco local, sem mudar código para contornar isso.
- Capturas e recibos: `audit/output/club-tabs-stage1/` (ignorado pelo Git, sem credenciais).

## Fonte e cobertura real: publicação bloqueada

Uma consulta READ ONLY a Production expirou na conexão, antes de obter os dados. Não foi repetida. A identidade prévia foi reutilizada somente para investigar a API, não para autorizar gravação.
A coleta LaLiga EA SPORTS / API 140 / temporada 2026 parou na primeira resposta por `API_FOOTBALL_INCOMPLETE_RESPONSE`; as próximas três chamadas não foram feitas e nenhum snapshot real foi preparado/publicado.
A consulta oficial `/status`, separada da coleta, confirmou plano **Free ativo**, limite de 100 requisições/dia. A documentação oficial informa que Free em 2026 cobre 2022–2024, não a temporada 2026. Não houve contratação, upgrade, substituição de chave ou fallback para uma temporada antiga.

No snapshot READ ONLY anterior de 14/12/2026: 2.161 registros Club PUBLIC, 606 com ID API-Football e 40 identidades de liga VERIFIED (400 ligas cadastradas). São contagens de metadados armazenados, não clubes/temporadas certificados pela nova fonte nem páginas auditadas individualmente nesta etapa. Cobertura real obtida nesta etapa: **zero ligas/clubes validados para 2026; zero snapshots publicados**.

Referências oficiais consultadas:
- https://www.api-football.com/documentation-v3
- https://www.api-football.com/news/post/how-to-get-all-data-from-a-league-with-api-football

## Menor caminho para avançar

1. Ter uma fonte autorizada que disponibilize a temporada atual. A chave atual foi localizada sem expor seu conteúdo, mas seu plano não comprova acesso a 2026. Não pedir chaves pelo chat, não contratar automaticamente e não reutilizar 2024 como atual.
2. Reconciliar os commits exclusivamente de clubes com o código público/master mais recente, preservando a release paralela de perfis.
3. Reconfirmar identidade do banco por READ ONLY, backup e estado das migrations; coletar uma liga piloto com orçamento limitado, revisar IDs/participantes/temporada e guardar os envelopes no pacote.
4. Repetir a leitura do pacote real no isolado e Preview protegido com banco isolado comprovado, em PT/EN e desktop/mobile. Até aqui só houve validação local sintética.
5. Aplicar somente as migrations pendentes após os gates e publicar o código compatível; o leitor sem pacote continua indisponível. Publicar um pacote real e conferir por leitura independente, antes de ampliar a coleta.

## Comando operacional preparado (não executado em Production)

`scripts/publishClubCompetition.ts` usa exclusivamente `DIRECT_URL` do ambiente administrativo existente e exige todos os parâmetros explícitos: `--bundle`, `--expected` (NONE na primeira publicação), `--revision`, `--cluster-id`, `--database-oid` e `--receipt`. O recibo deve ficar em `audit/output/` e não ser sobrescrito.

Modos: `--publish`, `--reconcile` (somente leitura) e `--revert`. A conexão física é conferida antes de qualquer escrita. Em resultado incerto, executar primeiro `--reconcile` com novo arquivo de recibo; não reenviar publicação cegamente. Reversão exige o ID/revisão atuais, preserva todos os snapshots e não apaga histórico. Não é um cron nem uma API pública.

As abas Estatísticas, Transferências, Troféus e História permanecem na etapa seguinte; não foram preenchidas com inferências do elenco.

## Conferência pública sem publicação

Quatro GETs espaçados do Real Madrid em PT/EN responderam 200. Não há payload
real das novas abas no HTML observado (`data-domain=real` ausente e sem
classificação/partidas 2026). O Calendário continua como estado futuro no
código público atual; o componente local novo não foi publicado. Esta
conferência de um clube não certifica os demais clubes. A nova Production dos
perfis permanece intacta.
