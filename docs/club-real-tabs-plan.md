# Abas dos clubes: dados reais por temporada

Estado conferido no commit de Production `bfbc521` (14/12/2026). Esta frente é
separada da auditoria dos perfis de jogadores e não altera o contexto Game.

## Estado atual

`app/[locale]/clubes/[slug]/page.tsx` implementa Visão geral e Elenco. As abas
Estatísticas, Calendário, Transferências, Troféus e História retornam o mesmo
placeholder `soon`. A Classificação real ainda não existe. A página da liga
também não contém tabela de classificação.

`Club.apiFootballId` existe; `League` não tem vínculo persistido com a liga da
API-Football. `ClubOfficialLineupSnapshot` registra algumas escalações de jogos,
mas não substitui o calendário ou a tabela. `PlayerTransfer` e `PlayerTrophy`
pertencem a jogadores; agregá-los pelo elenco atual produziria uma história
incorreta do clube.

## Contrato de dados antes da apresentação

| Aba | Fonte e chave | Dados exibíveis | Limite |
| --- | --- | --- | --- |
| Classificação | `/standings`, liga da fonte + temporada; clube por `Club.apiFootballId` | posição, J/V/E/D, gols, saldo, pontos e grupo/fase quando houver | não inferir classificação de liga sem cobertura ou de outra temporada |
| Calendário | `/fixtures`, equipe da fonte + temporada, com ID único da partida | data/fuso, competição, adversário, casa/fora, placar e status | partida adiada/cancelada não conta como resultado |
| Estatísticas | `/teams/statistics`, equipe + liga + temporada | partidas, resultados, gols e demais campos presentes | não somar estatísticas dos jogadores do elenco atual |
| Transferências | `/transfers?team=`, equipe verificada | entradas e saídas por data e ID, tipo/valor bruto da fonte | não tratar taxa de transferência como valor de mercado |
| Troféus | fonte institucional por competição e temporada, com clube vencedor verificado | competição, edição, colocação e evidência | `/trophies` da API-Football documenta jogadores/técnicos, não títulos do clube |
| História | registros institucionais documentados, por clube | fundação, estádio e marcos com fonte e precisão temporal | sem narrativa ou datas geradas a partir do nome do clube |

## Sequência de implementação

### Ampliação aprovada após a publicação da LaLiga 2026/27

O Calendário do clube deve reunir jogos de **todas as competições reais comprovadas**.
Os 38 jogos da liga já conhecidos permanecem; jogos de copa e torneios europeus
entram à medida que a fonte publica os confrontos. Ausência de partida futura
em copa não significa eliminação. Cada linha deve identificar competição, edição,
rodada/fase e horário; o ID da partida evita duplicação entre coletas.

Na aba Classificação, o visitante seleciona a competição. Mostrar a tabela
somente quando houver snapshot de classificação dessa edição (inclusive fases
de liga europeias). Para copas eliminatórias sem tabela, mostrar a fase do
último jogo relatado, do jogo em andamento ou do próximo confronto informado,
com o estado explícito. Nunca inferir avanço de fase por vitória ou completar
chaves futuras. Cada competição exige identidade, temporada, participantes e
snapshot independentes; a leitura pública não consulta a API.

O código publicado ainda lê apenas a liga Real 2026/27. A ampliação requer
auditoria de competições por clube, persistência e atualização incremental por
competição, interface e ensaio isolado antes de qualquer publicação.

O preparador local de `/fixtures?team=...&season=...` agora separa a resposta por
ID de competição. Somente IDs com nome, tipo e temporada revisados saem como
candidatos; os outros são listados para revisão. Resposta paginada/incompleta,
partida duplicada, temporada divergente e jogo de outro clube bloqueiam o lote.
Um torneio ainda sem confrontos na resposta não gera snapshot vazio nem apaga
uma agenda anterior. O preparador não faz chamadas à API nem escreve no banco.

### Decisão de data: Supercopa 2027

A RFEF informa Real Sociedad–Real Madrid, semifinal 2, em 03/02/2027 às 20h
na Espanha, 22h em Istambul (19h UTC). A auditoria da API-Football identificou
o jogo 1598253 em 02/02/2027. É uma divergência real, não um ajuste de fuso.
Fonte oficial: <https://rfef.es/es/noticias/la-rfef-presenta-en-estambul-la-supercopa-de-espana-2027>.

O usuário escolheu a data da RFEF para exibição. Preservar a linha bruta da API
e registrar decisão versionada com o ID da competição, temporada, IDs dos dois
clubes e timestamp bruto **exato** do envelope congelado. Se qualquer campo
divergir, a correção não se aplica e o jogo volta à revisão. O módulo
`clubFixtureDateDecision.ts` implementa essa comparação; o timestamp do teste
é sintético. Ainda não há decisão preenchida com o timestamp real, nem
publicação da Supercopa. Não tratar a final sem participantes como jogo do clube.

1. **Identidades e cobertura.** Reconciliar cada `League` com o ID, país, tipo
   e temporadas da API-Football; guardar evidência e conflitos. Conferir
   `Club.apiFootballId` na temporada, sem juntar por nome. Medir quantos clubes
   e ligas podem receber cada aba antes de qualquer escrita.
2. **Classificação e calendário.** Criar snapshots imutáveis, por fonte,
   temporada e identidade, com payload/hash, `observedAt` e seleção atual
   versionada. Sincronização explícita fora do request público, idempotente,
   retomável e com orçamento de API/429. O leitor público usa apenas snapshots
   publicados. Validar grupos, playoffs, ano civil e temporadas cruzadas.
3. **Estatísticas e transferências.** Usar o mesmo vínculo comprovado e conservar
   o tipo bruto de cada transferência. Mostrar temporada, competição e estado
   de atualização. Não publicar totais quando a cobertura for parcial.
4. **Troféus e história.** Preparar registros próprios com fonte, identidade,
   período e revisão. Publicar só fatos comprovados; ausência de evidência
   continua como indisponível.
5. **Validação e lançamento.** Ensaiar migrações e sincronização em banco
   isolado; comparar a leitura antes/depois; testar PT/EN, 390/1365 px,
   clubes com e sem dados, calendário e tabela em ligas de formatos diferentes.
   Conferir catálogo e perfis Game/Real antes de promover.

Não fazer chamadas à API-Football durante a renderização das páginas. Uma
resposta HTTP 200 ou `coverage=true` não garante dados para toda partida:
validar `errors`, `results`, paginação e conteúdo. Mostrar estado indisponível
quando não houver snapshot publicado. Atualização automática deve respeitar
o orçamento da assinatura e não repetir a coleta por visitante.

Referências oficiais: <https://www.api-football.com/documentation-v3> e
<https://www.api-football.com/news/post/how-to-get-all-data-from-a-league-with-api-football>.

## Etapa de leitura preparada (sem publicação)

Os modelos aditivos `LeagueStandingsSnapshot` e `ClubFixtureSnapshot` e o leitor
das abas Classificação e Calendário estão preparados. Apenas snapshots com
`publishedAt` definido são lidos. O payload é recusado se liga, temporada,
clube/equipe ou IDs de partidas forem incompatíveis. A interface exibe a
temporada da fonte e um estado indisponível sem snapshot. A migration ainda
não foi aplicada e não há snapshots publicados. Portanto, essas abas ainda não
exibem dados reais em Production.

## Auditoria da fonte preparada (somente leitura)

`scripts/auditClubCompetitionSource.ts --league <slug> --season <ano da fonte>`
consulta o vínculo de liga verificado e os clubes públicos em transação SQL
somente leitura. Com `DATABASE_URL` e `API_FOOTBALL_KEY` configurados no
ambiente de execução, faz no máximo quatro chamadas: liga/temporada, equipes,
classificação e partidas. Não faz retry; para ao receber 429. Exige envelope
completo, paginação única, liga do tipo campeonato, temporada, país e IDs de
equipes coerentes. Registra contagens e hashes no stdout, sem incluir a chave.

`lib/clubCompetitionImport.ts` prepara os payloads de classificação e partidas
por clube de forma determinística. Uma equipe local só entra se o ID da fonte
constar na lista de participantes; qualquer conflito de identidade ou partida
invalida a coleta. Esse comando **não grava** os snapshots nem seleciona dados
para publicação. Antes da próxima etapa, conferir a cobertura e o formato de
ligas com grupos e temporadas de ano civil, aplicar a migration em banco
isolado e implementar a revisão e promoção atômica dos snapshots.

## Continuação local da Etapa 1

Ver `docs/club-real-tabs-stage1.md` para a publicação atômica, reversão, ensaio
PostgreSQL e gates restantes. O acesso atual da API-Football é Free; a coleta
2026 foi recusada pelo preflight de envelope. Não há snapshots reais novos
publicados. O próximo passo depende de fonte autorizada para a temporada
atual e de reconciliação seletiva com a Production que avançou para `dcba145`.

## LaLiga 2026/27 — continuação Pro

A identidade Real da edição foi associada por versão, sem alterar país ou liga
global dos clubes. Os 20 participantes e o pacote real passaram no banco local.
Ver `docs/club-real-laliga-2026.md` para cobertura, evidências, controles e
recuperação. Nada desta continuação foi publicado em Production; o relato Free
acima é histórico da primeira etapa, não o estado atual da chave Pro.
