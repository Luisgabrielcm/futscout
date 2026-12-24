# LaLiga Real 2026/27 — identidade resolvida e pacote ensaiado

**VALIDADO LOCALMENTE, NÃO PUBLICADO.** A tabela e o calendário ainda não estão atualizados no FutScout público. Nenhuma escrita, migration ou deploy foi executado em Production.

## Código e Production

Base de trabalho 0b69a03, branch codex/club-real-tabs-stage1. Production foi conferida por API oficial Vercel: dcba145fc1feb911eb362df755955f9f68090dc4 / dpl_HZoRXZSVXMWfHbSkPR9FarMGfbZj. Foi reconfirmada ao final. Master remoto: 22bd083af0a0f84edb3e06826f47563d12d9741b. A release dcba145 foi integrada somente à worktree local; os arquivos dos perfis, lib/prisma, potencial, FC IQ e PlayStyles permanecem idênticos à Production. Os artefatos privados de perfil, escopo autenticado, raízes de transição e batches já publicados foram preservados por cópia exata/hash do checkout da release, nunca commitados ou executados. Checkout original, master e remotos não foram alterados.

A consulta READ ONLY inicial confirmou o banco esperado e verificou que nenhuma das quatro tabelas de snapshots/publicação desta frente existe em Production. Portanto os dados da auditoria não foram presumidos publicados.

## Etapa 1 — correção de identidade

O campo global League.country permanece Não informado. Não foi substituído por inferência nem atualizado silenciosamente. Foi criada a associação api-football-140-2026-real-v1, exclusivamente REAL_COMPETITION_SEASON: liga local cmt94rzm4000b5gucw3hp7cx7, API 140, país Spain/ES, edição 2026, intervalo 15/08/2026–30/05/2027 e 20 participantes exatos. Hash da associação: b8e4483546a03e05cf88eac9a538b15754e9b94bfe7ee971131587b8015d3231. Os envelopes de liga/equipes e as páginas oficiais citadas ao fim fundamentam a decisão.

Cada membro congela ID local, ID EA do clube, ID API-Football, slug e liga de catálogo esperada. Nome semelhante não autoriza associação. Málaga 535, Deportivo 544 e Racing 4665 continuam no vínculo global de catálogo anterior; passam a integrar **a competição Real 2026/27** nas novas abas. Não foi alterado o contexto Game nem a liga de nenhum jogador. Uma mudança inesperada de país, ID, slug, liga ou conjunto de participantes continua bloqueada.

O leitor resolve essa associação antes de consultar o snapshot. Com pacote válido, o cabeçalho das duas abas mostra a liga Real correspondente, inclusive para os três clubes. Sem prova/snapshot, mostra indisponibilidade, sem usar a liga Game como se fosse Real. Visão geral e Elenco mantêm o comportamento publicado.

## Etapa 2 — pacote real

Fonte original: API-Football Pro ativo; coleta de 14/12/2026 às 21:09:05–21:09:07 America/Cuiaba (15/12/2026 01:09 UTC). Foram cinco GETs na auditoria original, reutilizados nesta etapa sem repetir a coleta: status e quatro endpoints. Não foram feitas novas chamadas à API-Football nesta continuação.

20 participantes, 20 linhas de classificação, 380 partidas únicas, 38 por clube (19 casa/19 fora). **162 encerradas e 218 agendadas**, não 380 disputadas. A soma dos jogos da classificação é 324 = 2 × 162. O contrato revisado da edição impede substituir o calendário por resposta truncada, pares duplicados ou uma tabela incompatível. Não presume esse formato para outras ligas.

A rodada é lida de league.round da própria partida. Todos os 380 jogos têm essa evidência. A rodada 23 do payload está parcialmente disputada: duas encerradas e oito agendadas; isso é preservado, sem completar resultados. Datas/adiamentos não são transformados em resultados nem usados para deduzir rodada. O parser conserva os campos originais; a interface apenas apresenta o número da rodada quando o formato Regular Season é explícito.

Hash agregado da fonte: 014a8cd2b6dd78856db8cf651a454e6af6ecdc929ab017f8d47fb7e9ab6d32f2. Hash do pacote: 9a7f81e451be98a9a6d6f59237b2c3f3bccddebbf653c726749ef0ee1785c1d9. A matriz completa de W/D/L, gols, saldo, partidas e identidade está em audit/output/club-real-identity-v1/coverage.csv; envelopes e evidências ficam no mesmo diretório ignorado pelo Git. Não contêm credenciais.

| Clube da fonte | API ID | Pos. | Pts | J | Calendário | Encerradas | Agendadas | Vínculo |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Real Madrid | 541 | 2 | 40 | 17 | 38 | 17 | 21 | Mesmo vínculo local |
| Barcelona | 529 | 1 | 48 | 17 | 38 | 17 | 21 | Mesmo vínculo local |
| Atletico Madrid | 530 | 3 | 35 | 17 | 38 | 17 | 21 | Mesmo vínculo local |
| Athletic Club | 531 | 7 | 24 | 16 | 38 | 16 | 22 | Mesmo vínculo local |
| Real Betis | 543 | 4 | 31 | 16 | 38 | 16 | 22 | Mesmo vínculo local |
| Villarreal | 533 | 8 | 24 | 16 | 38 | 16 | 22 | Mesmo vínculo local |
| Real Sociedad | 548 | 6 | 25 | 17 | 38 | 17 | 21 | Mesmo vínculo local |
| Celta Vigo | 538 | 16 | 14 | 16 | 38 | 16 | 22 | Mesmo vínculo local |
| Osasuna | 727 | 12 | 19 | 16 | 38 | 16 | 22 | Mesmo vínculo local |
| Valencia | 532 | 15 | 17 | 16 | 38 | 16 | 22 | Mesmo vínculo local |
| Getafe | 546 | 18 | 13 | 16 | 38 | 16 | 22 | Mesmo vínculo local |
| Rayo Vallecano | 728 | 14 | 18 | 16 | 38 | 16 | 22 | Mesmo vínculo local |
| Espanyol | 540 | 13 | 18 | 16 | 38 | 16 | 22 | Mesmo vínculo local |
| Sevilla | 536 | 5 | 26 | 16 | 38 | 16 | 22 | Mesmo vínculo local |
| Alaves | 542 | 9 | 21 | 16 | 38 | 16 | 22 | Mesmo vínculo local |
| Elche | 797 | 19 | 12 | 16 | 38 | 16 | 22 | Mesmo vínculo local |
| Deportivo La Coruna | 544 | 11 | 19 | 16 | 38 | 16 | 22 | Real 2026 versionado |
| Racing Santander | 4665 | 10 | 21 | 16 | 38 | 16 | 22 | Real 2026 versionado |
| Levante | 539 | 17 | 13 | 16 | 38 | 16 | 22 | Mesmo vínculo local |
| Malaga | 535 | 20 | 5 | 16 | 38 | 16 | 22 | Real 2026 versionado |

## Comparação oficial

Barcelona 48/17, Real Madrid 40/17 e Atlético 35/17 coincidem com a classificação oficial consultada; também foram comparados rank, V/E/D, gols e saldo. A jornada 17 dos próximos Sevilla–Racing, Valencia–Espanyol e Osasuna–Villarreal coincide com league.round no payload e com o HTML local. É uma amostra oficial, não comparação independente de todos os 380 jogos. Datas e scores dos três jogos encerrados anteriormente auditados foram preservados. A diferença de uma hora entre páginas ES e GB é tratada por UTC explícito na interface; não foram modificados os timestamps originais nem deduzido um fuso a partir do idioma.

Fontes: https://www.laliga.com/en-GB/laliga-easports/standing e https://www.laliga.com/en-GB/laliga-easports/results/2026-27/gameweek-17 .

## Ensaio PostgreSQL e leitura independente

Banco local descartável em loopback, com schema Prisma completo da branch e as duas migrations reais pendentes aplicadas na ordem. Inclui constraints e triggers de imutabilidade das quatro novas tabelas. O diff do schema ensaiado para Prisma retornou migration vazia. Não é clone integral dos dados de Production e não reexecuta todos os gatilhos legados de tabelas que o writer não modifica.

O mesmo writer real publicou um pacote com uma classificação, 20 calendários e um recibo. Dez controles: indisponível antes da publicação; revisão divergente; falha na terceira fixture com rollback total; resposta COMMIT perdida; reconciliação sem reenviar; leitura independente Prisma dos 20 clubes e hashes SQL; idempotência com zero INSERT/UPDATE/DELETE; três associações Real; três não participantes indisponíveis; slug inesperado bloqueado/restaurado e mudança de temporada indisponível. Alguns controles agrupam mais de uma asserção.

Publicação/reconciliação injetada: 396 ms; leitura dos 20 clubes: 1.342 ms. São medições locais, não projeção para Vercel. O guard final de calendário foi revalidado no pacote e no writer idempotente com zero novas escritas.

Reversão em cópia de banco separada, com schema/dados completos do ensaio: Current voltou a NONE, revisão 2; todos os 20 leitores ficaram indisponíveis; a classificação, os 20 calendários e o recibo foram preservados. Uma reversão repetida com precondição antiga foi recusada. Hashes de Club e League antes/depois permaneceram iguais. A injeção de slug ocorreu somente no isolado e foi restaurada; não representa mudança de dado em Production.

## Interface e checks

80 GETs locais: 20 clubes × duas abas × PT/EN. 32 cenários visuais: Real Madrid e os três clubes antes divergentes, duas abas, dois idiomas e 390/1365 px. Todas as tabelas têm 20 linhas ou 38 jogos; nenhuma rolagem horizontal da página; a tabela pode rolar internamente. Amostras DOM de pontos/jogos e rodada 17 conferidas. Catálogo local 200, login admin 200, API admin anônima 401. Não foi feito login do proprietário.

24 testes focados aprovados. Prisma/schema, TypeScript, lint do código (artefatos de audit/output excluídos), build webpack e git diff --check aprovados. Os componentes e valores de jogadores não foram modificados. Não houve Preview remoto: a validação desta etapa é local e usa os dados reais congelados, não fixtures sintéticas para preencher lacunas. Os testes unitários de falha usam mocks; não entraram nos snapshots.

Capturas locais em audit/output/club-real-identity-v1/captures. Ícones genéricos no ensaio decorrem de o banco local não conter o Registry de assets completo; não certificam nem alteram a cobertura visual de Production.

## Sincronização preparada, não ativada

scripts/runClubCompetitionSync.ts --plan não acessa a API nem escreve no banco. O job --run requer flag explícita, conexão administrativa existente e identidade física esperada; não há endpoint público nem agendamento instalado. Frequência: executor horariamente; coleta horária em dias com partidas/andamento e a cada seis horas nos demais. Até 96 GETs/dia para esta liga, contra limite Pro observado de 7.500/dia, sem reserva implícita do orçamento das outras integrações. Não é feed ao vivo: o horário da coleta fica visível.

Há lock de sessão contra execuções concorrentes, precondição Current/revisão, quatro GETs máximos, parada em 429/erro/incoerência e sem retry automático. Intenção e pacote são gravados antes da transação; intenção sem recibo bloqueia a execução seguinte até reconciliação. O executor precisa disco persistente; não ativar em filesystem efêmero. Liga/temporada/participantes não são atualizados por tentativa de nomes. Ao fim de 2026/27, o job exige nova revisão em vez de publicar a temporada antiga como atual.

O leitor público só lê PostgreSQL; não importa o coletor. TTL de segurança de 48 h e intervalo da temporada continuam válidos. Se o job falhar, a última atualização fica explícita; após o limite, o leitor retorna indisponível.

## Publicação futura e recuperação

1. Reconfirmar SHA/deployment, identidade do banco, backup recuperável, versões de identidade e hashes; rever data/frescor dos envelopes. Se qualquer estado divergir, parar sem recalcular silenciosamente.
2. Conferir a conexão/permissões administrativas do executor existente sem expor credenciais. Não ativar o job ainda.
3. Validar um Preview remoto com banco isolado próprio antes da release. Nunca presumir que o antigo Preview compartilha este banco local.
4. Aplicar somente 20261214000000_club_competition_snapshots e 20261214010000_club_competition_publication se ainda pendentes. Publicar código reconciliado em deployment protegido sem domínio e validar indisponibilidade segura/controles.
5. Publicar o pacote real em transação e reconciliar Current/recibo/hashes por leitura independente. A primeira precondição esperada é Current ausente/NONE e revisão 0; não assumir isso sem preflight.
6. Conferir as 20 leituras e amostras no domínio protegido e público antes de dizer atualizado; ativar agendamento só separadamente.

Resultado incerto: consultar primeiro, nunca reenviar cegamente. Antes de reverter, suspender o executor/agendamento para impedir republicação automática. Reversão de primeira publicação: selecionar o Current anterior (NONE) via writer com ID/revisão exatos; revisão vira 2 e histórico permanece. Se necessário, rollback de código para o deployment público anterior registrado, preservando também seus artefatos privados. Nenhum apagamento de snapshots, alteração global de clube/país ou exclusão de histórico é necessário.
