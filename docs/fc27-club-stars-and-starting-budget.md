# Estrelas e orçamento inicial dos clubes no FC27

Esta publicação só lê dados pelo `Club.externalId` (ID de equipe da EA) na
visão Game. A visão Real mantém seu próprio painel sem valores do jogo. Não
altera jogadores, vínculos, elencos, classificações nem saldo de um save.

## Estrelas

O banco **base** do FC27 em `eafc-db-kit` tem 870 equipes em `teams` e 11
faixas em `starratingboundaries`. A interface aplica a faixa ao
`teams.overallrating` da mesma base, sem aplicar a fórmula ao Rating FutScout.
A fonte binária `templates/FC 27/fifa_ng_db.db` tem SHA-256
`92938136ad6a0e1ba272cecf5df07ddc2a38bbe18913df5c5b253206acb18641`.
Leitor e campos no commit `1464907bf4e726504d8b3ce15ffd0a552990565e`:
https://github.com/ViniMacacari/eafc-db-kit/blob/1464907bf4e726504d8b3ce15ffd0a552990565e/docs/fc27-types.md

Os 611 IDs dos grupos FC27 versionados em `lib/fc27CareerLeagues1202.json`
estão nessa base. A nota pode diferir de uma atualização de elenco posterior;
por isso a UI diz “FC27 · base”. Clubes sem ID EA ou nota válida não recebem
estrelas calculadas por nome ou pelo Rating FutScout.

## Orçamento

`teams.clubworth` representa valor do clube e não orçamento de contratações.
Na base examinada, `factory_teams.transferbudget` só tinha a equipe World XI,
sem cobertura dos clubes. O orçamento exibido vem da lista externa
https://fifauteam.com/transfer-budget-list-fc-27-career-mode/ para uma
**nova Carreira Original com configurações financeiras padrão**, em euros.
Não representa o saldo de um save em andamento. O HTML observado em
26/12/2026 tem SHA-256
`faeb91863553cf29efc0660f015f8318b83c521f68dd6f4fe4cf3b324e2af330`.

O importador vinculou 671 de 674 entradas da lista aos IDs EA da base:
nomes e gêneros idênticos ou aliases por ID revisados no script. Três entradas
não tinham equipe correspondente na base: East Bengal, Hyderabad e Rapid
București. Entre os 611 IDs dos grupos versionados, 599 têm orçamento e 12
permanecem sem orçamento comprovado por esta fonte. A UI exibe `—` nesses
casos, sem substituir pelo valor do clube nem pelo dinheiro de elencos salvos.

## Atualização e conferência

`lib/data/fc27ClubGameData.json` é imutável para esta captura e inclui os
hashes, o contexto da Carreira, as faixas e os valores por ID. Para gerar de
novo, use um export somente leitura das tabelas `teams` e
`starratingboundaries` do binário de hash acima, e o HTML congelado com o hash
acima. O script `scripts/build-fc27-club-game-data.py` valida os hashes do export e do HTML,
exige aliases explícitos e falha se dois nomes apontarem para o mesmo ID.
Instale o leitor `eafc-db-kit` nesse commit e `beautifulsoup4` e `lxml`
apenas no ambiente de importação. A leitura gera um export sem alterar o binário:

```bash
node scripts/extract-fc27-template-clubs.mjs /caminho/eafc-db-kit teams-export.json
python scripts/build-fc27-club-game-data.py teams-export.json budget.html lib/data/fc27ClubGameData.json
node --import tsx --test tests/unit/lib/fc27ClubGameData.test.ts
```

Uma nova revisão de elenco ou orçamento requer uma nova captura, revisão dos
aliases e dos 12 casos restantes. Não misturar esse dado Game com orçamento
real, valor de mercado de jogadores ou transferências reais.
